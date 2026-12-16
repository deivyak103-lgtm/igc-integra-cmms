# Constitución Arquitectónica — IGC INTEGRA CMMS-ERP v3.0

Este documento define las reglas normativas obligatorias para los Sprints 0 al 6 del sistema **IGC INTEGRA CMMS-ERP v3.0** (`igc-integra-cmms`).

---

## 1. Mapa Funcional: 4 Dominios · 11 Módulos + 2 Portales Externos

### Portales Independientes por Subdominio
1. **Vitrina Comercial Pública** (`catalogo.igcintegra.com` o `?catalogo=publico`): lectura exclusiva desde `catalogo_publico`, sin costos, fletes, márgenes ni proveedores.
2. **App Móvil de Campo** (`appmovil.igcintegra.com` o `?modo=movil`): interfaz dedicada de campo a pantalla completa (`MOD_9_MOVIL` no forma parte del menú de escritorio).

### Escritorio Corporativo (`app.igcintegra.com`) — 4 Dominios · 11 Módulos
1. **DIRECCIÓN Y FINANZAS**
   - `MOD_1_BI` — Tesorería y BI
   - `MOD_7_SENIAT` — Administración y SENIAT
2. **COMERCIAL**
   - `MOD_6_COMERCIAL` — Presupuestos y APU
   - `MOD_12_VENTAS` — Ventas y Catálogo
3. **OPERACIONES CMMS**
   - `MOD_2_ZONAS` — Clientes, Sedes y Áreas
   - `MOD_3_EQUIPOS` — Parque Tecnológico y QR
   - `MOD_4_OTS` — Órdenes de Trabajo
   - `MOD_5_PREVENTIVOS` — Confiabilidad y MP
   - `MOD_8_RECURSOS` — Proveedores, Kardex y RRHH
4. **INGENIERÍA Y SOPORTE**
   - `MOD_10_HELPDESK` — Mesa de Ayuda QR
   - `MOD_11_INGENIERIA` — HVAC y Gases

---

## 2. Arquitectura de Carpetas Objetivo

```text
src/
├── app/             # Shell ejecutivo, CommandPalette (Ctrl+K), proveedores raíz
├── apps/mobile/     # App móvil de campo desacoplada (migración gradual)
├── domain/          # Lógica pura de negocio y aritmética financiera (cero React / cero Firebase)
├── features/        # Módulos desacoplados por dominio (admin, treasury, budgets, assets, cmms...)
└── shared/          # Primitivas UI (shared/ui), hooks (shared/hooks) y utilidades transversales (shared/lib)
```

---

## 3. Reglas Estrictas de Dependencias

- **`src/domain/` es 100% puro:** prohibido importar `react`, `react-dom`, `firebase/*` o acceder a `window.localStorage` dentro de `src/domain/`.
- **Aislamiento entre features:** ninguna carpeta bajo `src/features/<featureA>` puede importar archivos internos de `src/features/<featureB>`. Toda comunicación compartida pasa por `src/domain/` o `src/shared/`.
- **TypeScript incremental:** todo archivo nuevo en `src/domain/`, `src/shared/`, `src/app/` y `src/features/` debe tiparse limpiamente y pasar `tsc --noEmit` con `strict: true`.

---

## 4. Estándar Financiero y Fiscal (USD / VES · SENIAT)

- **Aritmética entera obligatoria:** todos los cálculos monetarios y cambiarios deben usar exclusivamente `src/domain/finance/treasuryMath.js` (centavos/céntimos enteros seguros + `BigInt` con redondeo half-up + `hoyCaracasISO()` en `America/Caracas`).
- **Formateo único:** toda presentación visual de montos y tasas debe usar `src/domain/finance/formatters.ts` (`formatUSD`, `formatVES`, `formatRate`) o el componente `<MoneyText />`.
- **Prohibiciones contables absolutas:**
  - Cero tasas quemadas (`45.5` u otros valores ficticios); si no hay tasa BCV configurada, manejar explícitamente `null`.
  - Cero `deleteDoc()` sobre colecciones financieras/fiscales (`tesoreria_cuentas`, `tesoreria_movimientos`, `presupuestos_maestro`, `facturas_seniat`); usar anulación transaccional auditada con motivo `>= 10` caracteres.
  - Cero `Math.random()` para identificadores; usar `generateEntityId(prefix)` basado en Web Crypto API (`crypto.randomUUID`).

---

## 5. Estándar Zero-Trust y Seguridad de Datos

- **Segregación de PII:** los componentes operativos y el chat interno deben consultar `igc_directorio_interno` (nunca `igc_usuarios`, reservado a Presidencia/CEO y validación propia).
- **Acceso a datos:** prohibido introducir llamadas directas a `firebase/firestore` dentro de archivos `.jsx`/`.tsx` nuevos; encapsular toda persistencia en servicios o repositorios de feature.
- **Contención destructiva:** prohibido reintroducir botones o funciones `*ToZero` / borrados masivos, o `deleteDoc()` silenciosos durante lecturas.
- **Excel seguro:** toda lectura/importación de archivos `.xlsx` debe usar `import('exceljs')` dinámico con límite de tamaño (`<= 10 MB`) y rechazo de `.xls` binario antiguo.

---

## 6. Estándar Visual y Sistema de Diseño (Slate + Indigo)

- **Paleta y tipografía:** superficie base Slate (`#f8fafc`), paneles blancos (`#ffffff`) con bordes sutiles `border-slate-200`, sidebar ejecutivo `#0f172a`, acento primario Indigo (`indigo-600`), fuente `Inter` con cifras alineadas `tabular-nums whitespace-nowrap`.
- **Cero emojis decorativos:** usar exclusivamente iconografía vectorial `lucide-react` con trazos consistentes.
- **Jerarquía de pantalla:** cabecera global blanca de una sola fila (`56px` / `h-14`), encabezados de módulo compactos con `<PageHeader />` (prohibidos los banners oscuros gigantes dentro de las vistas).
- **Densidad y tablas:** patrón *Master-Detail* con `<Drawer />` lateral para detalle/edición; máximo **6 columnas visibles** por tabla principal para evitar desbordes horizontales en `1280px` y `1440px`.
- ** Accesibilidad y navegación:** primitivas basadas en Radix UI (`src/shared/ui/`), paleta global `Ctrl+K` (`cmdk`) y estado de navegación reflejado en URL (`?module=`) validado contra RBAC (`canAccessModule`).

---

## 7. Compuertas de Calidad por Sprint

Ningún sprint o PR puede cerrarse sin superar en verde las tres compuertas locales:

1. `npm run test` — 100% de suites Vitest aprobadas.
2. `npm run typecheck` — `tsc --noEmit` con **0 errores**.
3. `npm run build` — compilación limpia de producción en Vite 8 con code-splitting verificado.
