import React from 'react';
import { SalesCatalogWorkspace } from '../../features/catalog/SalesCatalogWorkspace';

// Respaldo vacío por compatibilidad con MobileFieldApp.jsx (catálogo real en Firestore: salesCatalog)
export const INITIAL_SALES_CATALOG_SEED = [];

export function SalesCatalogPortal(props) {
  return <SalesCatalogWorkspace {...props} />;
}

export default SalesCatalogPortal;