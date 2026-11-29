"""ETL : API des ventes -> entrepot SQLite en etoile (+ CSV pour Power BI).

L'API est seulement lue. L'entrepot est reconstruit a chaque execution.
Les couts et les objectifs ci-dessous sont FICTIFS (demonstration).
"""
import csv
import json
import sqlite3
import urllib.request
from datetime import date
from pathlib import Path

API_URL = "http://127.0.0.1:8000/sales"
DOSSIER = Path(__file__).resolve().parent
BASE = DOSSIER / "entrepot.db"
DOSSIER_CSV = DOSSIER / "dwh_csv"

# Cout d'achat unitaire en TND (fictif, fixe sur toute la periode)
COUTS = {"PC portable": 1800, "Smartphone": 850, "Tablette": 640,
         "Imprimante": 380, "Ecran": 450}

# Objectif de CA par mois et par region en TND (fictif, fixe a l'avance)
OBJECTIFS = {"Tunis": 120000, "Sfax": 100000, "Sousse": 82000, "Bizerte": 71000}
MOIS_OBJECTIFS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]

SCHEMA = """
DROP VIEW IF EXISTS v_kpi;
DROP VIEW IF EXISTS v_rentabilite_produit;
DROP VIEW IF EXISTS v_rentabilite_region;
DROP VIEW IF EXISTS v_objectifs;
DROP TABLE IF EXISTS fait_ventes;
DROP TABLE IF EXISTS fait_objectifs;
DROP TABLE IF EXISTS dim_date;
DROP TABLE IF EXISTS dim_produit;
DROP TABLE IF EXISTS dim_region;
DROP TABLE IF EXISTS dim_mois;
DROP TABLE IF EXISTS rejets;

CREATE TABLE dim_mois (
  mois_id TEXT PRIMARY KEY, annee INTEGER NOT NULL, mois INTEGER NOT NULL);
CREATE TABLE dim_date (
  date_id INTEGER PRIMARY KEY, date TEXT NOT NULL,
  mois_id TEXT NOT NULL REFERENCES dim_mois);
CREATE TABLE dim_produit (
  produit_id INTEGER PRIMARY KEY, produit TEXT NOT NULL UNIQUE,
  cout_unitaire REAL NOT NULL);
CREATE TABLE dim_region (
  region_id INTEGER PRIMARY KEY, region TEXT NOT NULL UNIQUE);
CREATE TABLE fait_ventes (
  vente_id TEXT PRIMARY KEY,
  date_id INTEGER NOT NULL REFERENCES dim_date,
  produit_id INTEGER NOT NULL REFERENCES dim_produit,
  region_id INTEGER NOT NULL REFERENCES dim_region,
  unites INTEGER NOT NULL, ca REAL NOT NULL,
  cout REAL NOT NULL, marge REAL NOT NULL);
CREATE TABLE fait_objectifs (
  mois_id TEXT NOT NULL REFERENCES dim_mois,
  region_id INTEGER NOT NULL REFERENCES dim_region,
  objectif_ca REAL NOT NULL, PRIMARY KEY (mois_id, region_id));
CREATE TABLE rejets (vente_id TEXT, motif TEXT NOT NULL, ligne TEXT NOT NULL);

CREATE VIEW v_kpi AS
SELECT SUM(ca) AS ca, SUM(cout) AS cout, SUM(marge) AS marge,
       ROUND(100.0 * SUM(marge) / NULLIF(SUM(ca), 0), 1) AS taux_marge_pct
FROM fait_ventes;

CREATE VIEW v_rentabilite_produit AS
SELECT p.produit, SUM(f.ca) AS ca, SUM(f.marge) AS marge,
       ROUND(100.0 * SUM(f.marge) / NULLIF(SUM(f.ca), 0), 1) AS taux_marge_pct
FROM fait_ventes f JOIN dim_produit p USING (produit_id)
GROUP BY p.produit;

CREATE VIEW v_rentabilite_region AS
SELECT r.region, SUM(f.ca) AS ca, SUM(f.marge) AS marge,
       ROUND(100.0 * SUM(f.marge) / NULLIF(SUM(f.ca), 0), 1) AS taux_marge_pct
FROM fait_ventes f JOIN dim_region r USING (region_id)
GROUP BY r.region;

-- Les ventes sont agregees au mois AVANT la jointure (pas de double comptage)
CREATE VIEW v_objectifs AS
WITH reel AS (
  SELECT d.mois_id, f.region_id, SUM(f.ca) AS ca
  FROM fait_ventes f JOIN dim_date d USING (date_id)
  GROUP BY d.mois_id, f.region_id)
SELECT o.mois_id, r.region, COALESCE(reel.ca, 0) AS ca, o.objectif_ca,
       ROUND(100.0 * COALESCE(reel.ca, 0) / NULLIF(o.objectif_ca, 0), 1)
         AS realisation_pct
FROM fait_objectifs o
JOIN dim_region r USING (region_id)
LEFT JOIN reel ON reel.mois_id = o.mois_id AND reel.region_id = o.region_id;
"""

TABLES = ["dim_mois", "dim_date", "dim_produit", "dim_region",
          "fait_ventes", "fait_objectifs"]


def extraire():
    # Ignore un eventuel proxy pour l'adresse locale
    ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with ouvreur.open(API_URL, timeout=30) as reponse:
        return json.load(reponse)


def transformer(lignes):
    """Controle chaque vente. Les lignes invalides sont isolees avec un motif."""
    valides, rejets, vus = [], [], set()
    for v in lignes:
        try:
            ident = str(v["id"])
            jour = date.fromisoformat(str(v["date"])[:10])
            produit = str(v["product"]).strip()
            region = str(v["region"]).strip()
            ca, unites = float(v["amount"]), int(v["units"])
            if ident in vus:
                raise ValueError("identifiant en double")
            if produit not in COUTS:
                raise ValueError(f"cout inconnu pour le produit '{produit}'")
            if region not in OBJECTIFS:
                raise ValueError(f"region inconnue '{region}'")
            if not (0 < ca < float("inf")) or unites <= 0:
                raise ValueError("montant ou unites invalides")
        except (KeyError, TypeError, ValueError) as erreur:
            rejets.append((str(v.get("id", "")), str(erreur),
                           json.dumps(v, ensure_ascii=False)))
            continue
        vus.add(ident)
        valides.append((ident, jour, produit, region, unites, ca))
    return valides, rejets


def charger(valides, rejets, chemin=BASE):
    con = sqlite3.connect(chemin)
    try:
        con.executescript("BEGIN;" + SCHEMA)  # tout ou rien
        con.execute("PRAGMA defer_foreign_keys = ON")
        produits = {p: i for i, p in enumerate(COUTS, 1)}
        regions = {r: i for i, r in enumerate(OBJECTIFS, 1)}
        con.executemany("INSERT INTO dim_produit VALUES (?,?,?)",
                        [(i, p, COUTS[p]) for p, i in produits.items()])
        con.executemany("INSERT INTO dim_region VALUES (?,?)",
                        [(i, r) for r, i in regions.items()])
        jours = sorted({v[1] for v in valides})
        mois = sorted(set(MOIS_OBJECTIFS) | {j.strftime("%Y-%m") for j in jours})
        con.executemany("INSERT INTO dim_mois VALUES (?,?,?)",
                        [(m, int(m[:4]), int(m[5:])) for m in mois])
        con.executemany("INSERT INTO dim_date VALUES (?,?,?)",
                        [(int(j.strftime("%Y%m%d")), j.isoformat(),
                          j.strftime("%Y-%m")) for j in jours])
        faits = []
        for ident, jour, produit, region, unites, ca in valides:
            cout = unites * COUTS[produit]
            faits.append((ident, int(jour.strftime("%Y%m%d")), produits[produit],
                          regions[region], unites, ca, cout, ca - cout))
        con.executemany("INSERT INTO fait_ventes VALUES (?,?,?,?,?,?,?,?)", faits)
        con.executemany("INSERT INTO fait_objectifs VALUES (?,?,?)",
                        [(m, regions[r], o) for m in MOIS_OBJECTIFS
                         for r, o in OBJECTIFS.items()])
        con.executemany("INSERT INTO rejets VALUES (?,?,?)", rejets)
        if con.execute("PRAGMA foreign_key_check").fetchall():
            raise RuntimeError("cle etrangere invalide")
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def exporter_csv(chemin=BASE, dossier=DOSSIER_CSV):
    dossier.mkdir(exist_ok=True)
    con = sqlite3.connect(chemin)
    for table in TABLES:
        curseur = con.execute(f"SELECT * FROM {table}")
        with open(dossier / f"{table}.csv", "w", newline="",
                  encoding="utf-8-sig") as f:
            sortie = csv.writer(f)
            sortie.writerow([c[0] for c in curseur.description])
            sortie.writerows(curseur)
    con.close()


def afficher(chemin=BASE):
    con = sqlite3.connect(chemin)
    for titre, requete in [
        ("INDICATEURS", "SELECT * FROM v_kpi"),
        ("RENTABILITE PAR PRODUIT",
         "SELECT * FROM v_rentabilite_produit ORDER BY marge DESC"),
        ("RENTABILITE PAR REGION",
         "SELECT * FROM v_rentabilite_region ORDER BY marge DESC"),
        ("OBJECTIFS (2 derniers mois)",
         "SELECT * FROM v_objectifs WHERE mois_id >= '2026-10' "
         "ORDER BY mois_id, region"),
        ("LIGNES REJETEES", "SELECT vente_id, motif FROM rejets"),
    ]:
        curseur = con.execute(requete)
        print(f"\n--- {titre} ---")
        print(" | ".join(c[0] for c in curseur.description))
        for ligne in curseur:
            print(" | ".join(str(x) for x in ligne))
    con.close()


def main():
    lignes = extraire()
    valides, rejets = transformer(lignes)
    if not valides:
        raise SystemExit("Aucune vente valide : entrepot non modifie.")
    charger(valides, rejets)
    exporter_csv()
    afficher()
    print(f"\n{len(lignes)} lues, {len(valides)} chargees, {len(rejets)} rejetees.")


if __name__ == "__main__":
    main()
