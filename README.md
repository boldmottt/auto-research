# auto-research

완성차 CMF · 신차 디자인 아카이브 정적 웹사이트.

## 로컬 확인

```bash
python3 -m http.server 4173
```

브라우저에서 `http://localhost:4173/`을 엽니다.

## 데이터 추가

- 브랜드 데이터: `data/brands/{brand_id}.json`
- 데일리 브리핑: `data/brief/YYYY-MM.json`
- 이미지: `images/brands/{brand_id}/`, `images/brief/YYYY-MM/`
- 전체 인덱스: `data/manifest.json`

푸시 전에 다음 명령으로 데이터를 검증합니다.

```bash
node scripts/validate_data.mjs
```
