# AI BI Assistant

Application de pilotage des ventes : tableau de bord, prévisions, alertes, assistant d'analyse et exports PDF/Excel.

> Les données de démonstration sont **fictives** (520 ventes générées sur 26 semaines). La baisse des imprimantes a été simulée pour tester la détection d'alertes.

## Aperçu

![Tableau de bord](docs/screenshots/dashboard.png)
![Alertes](docs/screenshots/alertes.png)
![Prévisions](docs/screenshots/previsions.png)
![Assistant](docs/screenshots/assistant.png)
![Rapport Power BI](docs/screenshots/powerbi.png)
![API](docs/screenshots/api.png)

## Fonctionnalités

- **Tableau de bord** : chiffre d'affaires, unités vendues, meilleure région, meilleur produit, évolution hebdomadaire, répartitions, filtres par région et produit.
- **Ventes** : ajout, modification, suppression, recherche et import CSV.
- **Prévisions** : projection du chiffre d'affaires sur 8 semaines (régression linéaire) avec intervalle de confiance à 90 %.
- **Alertes** : variations notables sur les 4 dernières semaines par rapport aux 4 précédentes.
- **Assistant** : questions en langage naturel sur les ventes (synthèse, classements, alertes, prévisions).
- **Exports** : rapports PDF et Excel.
- **Entrepôt de données et Power BI** : ETL vers un schéma en étoile (SQLite) et rapport Power BI (marge, objectifs).

## Technologies

- Front : React, TypeScript, Vite, Tailwind CSS, Recharts, jsPDF et ExcelJS (exports)
- API : Python, FastAPI, SQLAlchemy, SQLite
- BI : ETL Python (SQLite en étoile), Power BI

## Lancer le projet

### 1. API

Code de l'API : https://github.com/YoussefBecher/ai-bi-api

```powershell
git clone https://github.com/YoussefBecher/ai-bi-api.git
cd ai-bi-api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app
```

L'API tourne sur http://127.0.0.1:8000 et sa documentation sur http://127.0.0.1:8000/docs.

### 2. Front

```powershell
git clone https://github.com/YoussefBecher/ai-bi-web.git
cd ai-bi-web
npm install
npm run dev
```

L'application s'ouvre sur http://localhost:5173.

### 3. Données de démonstration

Importer un fichier CSV depuis la page **Ventes**, avec une ligne par vente :

```
date;région;produit;montant;unités
```

Dates acceptées : `AAAA-MM-JJ` ou `JJ/MM/AAAA`.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/health` | État du service |
| GET | `/sales` | Lister les ventes |
| POST | `/sales` | Ajouter une vente |
| POST | `/sales/bulk` | Importer plusieurs ventes |
| PUT | `/sales/{id}` | Modifier une vente |
| DELETE | `/sales/{id}` | Supprimer une vente |

## Modèle de données

L'entrepôt SQLite est une constellation de faits : deux tables de faits (`fait_ventes`, `fait_objectifs`) partagent des dimensions. `dim_date` est rattachée à `dim_mois` (début de flocon). Les lignes invalides sont isolées dans la table `rejets`.

```mermaid
erDiagram
    dim_mois ||--o{ dim_date : "mois_id"
    dim_date ||--o{ fait_ventes : "date_id"
    dim_produit ||--o{ fait_ventes : "produit_id"
    dim_region ||--o{ fait_ventes : "region_id"
    dim_mois ||--o{ fait_objectifs : "mois_id"
    dim_region ||--o{ fait_objectifs : "region_id"

    dim_mois {
        string mois_id PK
        int annee
        int mois
    }
    dim_date {
        int date_id PK
        string date
        string mois_id FK
    }
    dim_produit {
        int produit_id PK
        string produit
        float cout_unitaire
    }
    dim_region {
        int region_id PK
        string region
    }
    fait_ventes {
        string vente_id PK
        int date_id FK
        int produit_id FK
        int region_id FK
        int unites
        float ca
        float cout
        float marge
    }
    fait_objectifs {
        string mois_id PK
        int region_id PK
        float objectif_ca
    }
```
## Limites connues

- Pas d'authentification : à ne pas exposer avec de vraies données.
- Les prévisions reposent sur une régression linéaire simple, à lire comme une estimation.
