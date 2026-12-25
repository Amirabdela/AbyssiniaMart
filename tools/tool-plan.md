# Tool Plan — Group 5 (P2: E-Commerce Platform)

**Course:** SWEG5107 – Software Component Design (AASTU)  
**Team:** 6 Members (see Section 7 of [Project_Documentation_Group5_P2.docx](../docs/Project_Documentation_Group5_P2.docx))  
**Requirement (Section 3):** Select **at least two** tools from the assignment's approved tool list and justify each selection. Using more tools is encouraged.

## Chosen Tools Summary

| # | Area (Section 3) | Tool Chosen | Why Chosen | Actual Outputs & Links |
|---|---|---|---|---|
| 1 | **Repositories** | **GitHub** (Git + GitHub Actions) | Industry-standard version control, feature-branch PR review policy, individual member accountability, and automated CI on every push. | [github.com/Amirabdela/AbyssiniaMart](https://github.com/Amirabdela/AbyssiniaMart), `README.md`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`. |
| 2 | **Data Analysis & Notebooks** | **Python (`pandas`, `NumPy`, `matplotlib`, optional `seaborn`) + Google Colab** | Directly satisfies P2's suggested dashboard metrics (*sales by product & day, order status, payment success rate*) using free, reproducible scientific Python tooling without paid BI licenses. | [Google Drive Folder](https://drive.google.com/drive/folders/1VQY5wuR4RkPFwxnDJZUsRqE7c7acfTBR?usp=drive_link), [Colab Notebook](https://colab.research.google.com/drive/1mdaEYked7cDdVvGD8OC16fuku06_PTHZ?usp=sharing), `analytics/analyze_sales.py`, `analytics/ecommerce_sales_analysis.ipynb` (7 executed cells w/ inline plotting code), `analytics/data/` CSV + XLSX, `analytics/charts/*.png`. |
| 3 | **Design / Workflows** *(Supporting)* | **Visio-Structured Workflows** (Matplotlib-generated PNGs) | Covers all 4 workflows listed in Section 4 (business process, component interaction sequence, data flow, deployment/CI-CD) plus UML 2.x ball-and-socket diagram. Note: generated programmatically as high-resolution PNGs rather than native `.vsdx` files. | `docs/diagrams/uml-component-diagram.png`, `docs/diagrams/workflow-1-business.png`, `workflow-2-interaction.png`, `workflow-3-dataflow.png`, `workflow-4-cicd.png`. |
| 4 | **Collaboration / Agile Planning** *(Supporting)* | **Jira / Trello Backlog Package** | Organizes all 6 members across 3 sprints (18 items, **87 story points**) with clear component ownership and an illustrative release burndown chart derived directly from the CSV. Note: maintained locally as a CSV export rather than a live cloud board. | `tools/jira-trello/sprint-backlog.csv`, `docs/diagrams/sprint-burndown.png`. |

## Remaining Online Sync Actions for the Team
1. **GitHub Team History:** Ensure each of the 6 team members creates a feature branch, commits their assigned component work under their own GitHub account, and merges via reviewed Pull Request.
2. **Google Colab Refresh:** Re-upload the updated `analytics/ecommerce_sales_analysis.ipynb` (with full inline plotting code) to Google Drive/Colab, execute **Run all**, and confirm *"Anyone with the link can view"* access.
3. **Jira / Trello (Optional):** Import `tools/jira-trello/sprint-backlog.csv` into a live Jira or Trello board if demonstrating it interactively.
