# Frontend

`npm install`, `cp .env.example .env`, `npm run dev`. Build with `npm run build`, serve `dist/` and send unknown paths to `index.html`.

- `utils/api.js`: one axios instance with token refresh. `utils/AuthContext.jsx`: user, permissions (`can`) and dropdown data (`useLookups`).
- `components/ui/Table.jsx`: `DataTable` has search, sort, paging, Config, CSV and EXCEL for every list.
- `components/ui/Modal.jsx`: `FormModal` builds every dialog from a list of fields and shows the API's errors under them.
- `components/ui/Input.jsx`: `EditableField` is the label, value, pencil, SAVE, CANCEL row.
- The LiveChat bubble appears when `VITE_LIVECHAT_LICENSE` is set.
