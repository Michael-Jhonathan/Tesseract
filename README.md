# Tesseract — Architecture Showcase & R&D Presentation

Static bilingual website (`PT-BR` / `EN`) presenting the **Tesseract** neural architecture, its R&D evolution, measured benchmarks (A100 GPU and native C++ CPU execution), Python code-generation demo, B2B ROI simulator, and investment/partnership contact form.

## Structure

- `index.html`: Single-page horizontal showcase (`PT-BR` / `EN`).
- `styles.css`: Matte-carbon & precision-amber UI styles.
- `app.js`: Interactive 4D Tesseract canvas visualizations, horizontal navigation, ROI calculator, Python CPU demo player, and centralized i18n loader.
- `locales/pt-br.json` & `locales/us-en.json`: Centralized translation files (auto-detects browser language, with manual `PT / EN` toggle).
- `v11_demo_data.json`: Verified Python generation telemetry from V11 CPU runs.

> **Note:** This repository contains only the public static presentation website. Core model weights, training pipelines, and proprietary mathematical internals are kept private.
