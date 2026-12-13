# i18n glossary

> Draft translation, review welcome. German (de) and Italian (it) were drafted without native
> review; corrections by native speakers are appreciated.

## Rules

- Data Domain product terms stay in English where Dell does: MTree, Cleaning, DDFS, ASUP,
  Retention Lock, Cloud Tier, Active Tier, DD OS, DDBoost, NVRAM, Service Tag, Spare, Alerts.
- Units are never hard-coded in text: use `{{unit}}` (symbols per language and system, see
  `unitSymbols`). Throughput stays `MB/s` in en/de/it.
- Neutral phrasing: no "Sie"/"du"/"tu"/"Lei" address.
- Keys, `{{placeholders}}` and plural suffixes (`_one`/`_other`) must be identical across languages
  (enforced by `src/i18n/index.test.ts`).
- Keep slide-title strings short: German runs about 1.5x the French length.

## Terms

| Concept            | fr                     | en                 | de                       | it       |
| ------------------ | ---------------------- | ------------------ | ------------------------ | -------- |
| MTree              | MTree                  | MTree              | MTree                    | TBD (T5) |
| Cleaning           | Nettoyage              | Cleaning           | Cleaning (Bereinigung)   | TBD (T5) |
| Replication        | Réplication            | Replication        | Replikation              | TBD (T5) |
| Compression factor | Facteur de compression | Compression factor | Kompressionsfaktor       | TBD (T5) |
| Data reduction     | Réduction des données  | Data reduction     | Datenreduktion           | TBD (T5) |
| Deduplication      | Déduplication          | Deduplication      | Deduplizierung           | TBD (T5) |
| Retention Lock     | Retention lock         | Retention Lock     | Retention Lock           | TBD (T5) |
| Cloud Tier         | Cloud Tier             | Cloud Tier         | Cloud Tier               | TBD (T5) |
| Active Tier        | Active Tier            | Active Tier        | Active Tier              | TBD (T5) |
| Alerts             | Alertes                | Alerts             | Alerts                   | TBD (T5) |
| Enclosure / shelf  | Étagère                | Shelf              | Shelf                    | TBD (T5) |
| Disk               | Disque                 | Disk               | Disk                     | TBD (T5) |
| Uptime             | Disponibilité          | Uptime             | Verfügbarkeit / Laufzeit | TBD (T5) |
| Findings           | Constats               | Findings           | Befunde                  | TBD (T5) |
| Concerns           | Points d'attention     | Concerns           | Auffälligkeiten          | TBD (T5) |
| Annex              | Annexe                 | Annex              | Anhang                   | TBD (T5) |
| Severity           | Sévérité               | Severity           | Schweregrad              | TBD (T5) |
| Certificate        | Certificat             | Certificate        | Zertifikat               | TBD (T5) |
| Link               | Lien                   | Link               | Link                     | TBD (T5) |
| Fleet              | Parc                   | Fleet              | Systembestand            | TBD (T5) |
| Critical / Warning | Critique / Attention   | Critical / Warning | Kritisch / Warnung       | TBD (T5) |
