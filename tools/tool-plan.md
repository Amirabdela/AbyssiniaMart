# Tool Plan — Group 5 (P2: E-Commerce Platform)

**Course:** SWEG5107 – Software Component Design (AASTU)  
**Requirement (Section 3):** Select **at least two** tools from the assignment's approved tool list and justify each selection. Using more tools is encouraged.

## Chosen Tools Summary

| # | Area (Section 3) | Tool Chosen | Why Chosen | Actual Outputs Produced in This Repo |
|---|---|---|---|---|
| 1 | **Repositories** | **GitHub** (Git + GitHub Actions) | Industry-standard distributed version control, feature-branch PR review workflow, individual member accountability via commit history, and automated CI/CD on every push. | Local Git repository initialized with structured history, `README.md`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`. |
| 2 | **Data Analysis & Notebooks** | **Python (`pandas`, `NumPy`, `matplotlib`, `seaborn`) + Google Colab** | Directly satisfies P2's suggested dashboard metrics (*sales by product & day, order status, payment success rate*) using free, reproducible scientific Python tooling without paid BI licenses. | `analytics/analyze_sales.py`, `analytics/ecommerce_sales_analysis.ipynb` (executed with embedded outputs & charts), `analytics/data/` CSV + XLSX exports, `analytics/charts/*.png`. |
| 3 | **Design / Workflows** *(Bonus)* | **Visio-Structured Workflows** (SVG/PNG + Mermaid) | Covers all 4 workflows listed in Section 4 (business process, component interaction sequence, data flow, deployment/CI-CD). Ready to import/redraw in Microsoft Visio or draw.io. | `docs/diagrams/workflow-1-business.png`, `workflow-2-interaction.png`, `workflow-3-dataflow.png`, `workflow-4-cicd.png`, plus `uml-component-diagram.png`. |
| 4 | **Collaboration / Agile Planning** *(Bonus)* | **Jira / Trello Backlog Package** | Structures the 5-member team across 3 sprints with user stories, story points, assigned owners, and a sprint burndown chart. | `tools/jira-trello/sprint-backlog.csv`, `docs/diagrams/sprint-burndown.png`. |

## Manual Action Needed to Publish Online
Because this project was built locally offline without personal GitHub/Google/Jira credentials:
1. **GitHub:** Create a team repository on GitHub, push this folder, create feature branches for each team member's component, and verify the **Actions** tab turns green.
2. **Google Colab:** Upload `analytics/ecommerce_sales_analysis.ipynb` and `analytics/data/*.csv` to Google Drive/Colab, set sharing to *"Anyone with link can view"*, and paste the link into `README.md`.
3. **Jira / Trello (Optional Bonus):** Import `tools/jira-trello/sprint-backlog.csv` into your team Jira or Trello workspace.
