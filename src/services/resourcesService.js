// src/services/resourcesService.js
import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc
} from "firebase/firestore";
import { db } from "../config/firebase";

// =========================================================
// 1. GESTIÓN DE REPUESTOS E INSUMOS (Colección: repuestos)
// =========================================================

export const createRepuesto = async (partData) => {
  try {
    const docRef = await addDoc(collection(db, "repuestos"), {
      ...partData,
      sku: (partData.sku || "").trim(),
      nombre: (partData.nombre || "").trim(),
      categoria: partData.categoria || "Gases Medicinales NFPA 99",
      unidad: partData.unidad || "Pza",
      costoUnitarioUsd: Number(partData.costoUnitarioUsd) || 0,
      stockActual: Number(partData.stockActual) || 0,
      stockMinimo: Number(partData.stockMinimo ?? 2),
      proveedor: partData.proveedor || "",
      ubicacionAlmacen: partData.ubicacionAlmacen || "Almacén Central Caracas",
      createdAt: new Date().toISOString()
    });
    return docRef.id;
  } catch (error) {
    console.error("Error al crear repuesto:", error);
    throw error;
  }
};

export const getRepuestos = async () => {
  try {
    const querySnapshot = await getDocs(collection(db, "repuestos"));
    const items = querySnapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    return items.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
  } catch (error) {
    console.error("Error al obtener repuestos:", error);
    return [];
  }
};

export const updateRepuesto = async (partId, updatedData) => {
  try {
    const partRef = doc(db, "repuestos", partId);
    await updateDoc(partRef, {
      ...updatedData,
      costoUnitarioUsd: Number(updatedData.costoUnitarioUsd) || 0,
      stockActual: Number(updatedData.stockActual) || 0,
      stockMinimo: Number(updatedData.stockMinimo ?? 2),
      updatedAt: new Date().toISOString()
    });
    return true;
  } catch (error) {
    console.error("Error al actualizar repuesto:", error);
    throw error;
  }
};

export const updateSparePartStock = async (partId, nuevoStock) => {
  try {
    const partRef = doc(db, "repuestos", partId);
    await updateDoc(partRef, {
      stockActual: Math.max(0, Number(nuevoStock) || 0),
      updatedAt: new Date().toISOString()
    });
    return true;
  } catch (error) {
    console.error("Error al ajustar stock de repuesto:", error);
    throw error;
  }
};

export const deleteRepuesto = async (partId) => {
  try {
    const partRef = doc(db, "repuestos", partId);
    await deleteDoc(partRef);
    return true;
  } catch (error) {
    console.error("Error al eliminar repuesto:", error);
    throw error;
  }
};

// =========================================================
// 2. GESTIÓN DE CAPITAL HUMANO HH (Colección: personal)
// =========================================================

export const createPersonal = async (staffData) => {
  try {
    const docRef = await addDoc(collection(db, "personal"), {
      ...staffData,
      nombre: (staffData.nombre || "").trim(),
      cedula: (staffData.cedula || "").trim(),
      especialidad: staffData.especialidad || "Gases Medicinales NFPA 99",
      cargo: staffData.cargo || "Especialista Técnico",
      telefono: staffData.telefono || "",
      costoHoraUsd: Number(staffData.costoHoraUsd) || 0,
      disponibilidad: staffData.disponibilidad || "Disponible",
      createdAt: new Date().toISOString()
    });
    return docRef.id;
  } catch (error) {
    console.error("Error al crear especialista:", error);
    throw error;
  }
};

export const getPersonal = async () => {
  try {
    const querySnapshot = await getDocs(collection(db, "personal"));
    const items = querySnapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    return items.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
  } catch (error) {
    console.error("Error al obtener personal:", error);
    return [];
  }
};

export const updatePersonal = async (staffId, updatedData) => {
  try {
    const staffRef = doc(db, "personal", staffId);
    await updateDoc(staffRef, {
      ...updatedData,
      costoHoraUsd: Number(updatedData.costoHoraUsd) || 0,
      updatedAt: new Date().toISOString()
    });
    return true;
  } catch (error) {
    console.error("Error al actualizar especialista:", error);
    throw error;
  }
};

export const deletePersonal = async (staffId) => {
  try {
    const staffRef = doc(db, "personal", staffId);
    await deleteDoc(staffRef);
    return true;
  } catch (error) {
    console.error("Error al eliminar especialista:", error);
    throw error;
  }
};

// =========================================================
// 3. LOTE SEMILLA CORPORATIVO DE IGC INTEGRA, C.A.
// =========================================================

const REPUESTOS_SEMILLA_IGC = [
  {
    sku: "IGC-GM-001",
    nombre: "Lubricante Fluorado DuPont Krytox GPL-205 (Grado Oxígeno NFPA 99)",
    categoria: "Consumibles y Lubricantes Especiales",
    unidad: "Pza",
    costoUnitarioUsd: 95.00,
    stockActual: 6,
    stockMinimo: 2,
    proveedor: "MedGas Supply Intl",
    ubicacionAlmacen: "Almacén Central Caracas • Estante A1"
  },
  {
    sku: "IGC-GM-002",
    nombre: "Kit de Sellos Viton y Check Valve p/ Toma Mural Chemetron O2 / Vacío",
    categoria: "Gases Medicinales NFPA 99",
    unidad: "Kit",
    costoUnitarioUsd: 28.50,
    stockActual: 18,
    stockMinimo: 6,
    proveedor: "Allied Healthcare / MedGas",
    ubicacionAlmacen: "Almacén Central Caracas • Estante A2"
  },
  {
    sku: "IGC-GM-003",
    nombre: "Electroválvula de Purga Temporizada 1/2\" c/ Controlador DMC15 (Bottarini)",
    categoria: "Gases Medicinales NFPA 99",
    unidad: "Pza",
    costoUnitarioUsd: 110.00,
    stockActual: 2,
    stockMinimo: 2,
    proveedor: "Neumática Industrial Caracas",
    ubicacionAlmacen: "Almacén Central Caracas • Estante B1"
  },
  {
    sku: "IGC-HVAC-004",
    nombre: "Filtro Absoluto HEPA 99.97% (24x24x12\") Marco Galvanizado p/ Quirófano",
    categoria: "Climatización Hospitalaria HVAC",
    unidad: "Pza",
    costoUnitarioUsd: 185.00,
    stockActual: 4,
    stockMinimo: 2,
    proveedor: "Camfil / AAF Clínico",
    ubicacionAlmacen: "Almacén Central Caracas • Zona Limpia C1"
  },
  {
    sku: "IGC-EM-005",
    nombre: "Celda Galvánica Sensor de Oxígeno (FiO2) p/ Máquina de Anestesia / Ventilador",
    categoria: "Electromedicina y Equipos Críticos",
    unidad: "Pza",
    costoUnitarioUsd: 140.00,
    stockActual: 3,
    stockMinimo: 2,
    proveedor: "BioMed Parts",
    ubicacionAlmacen: "Gabinete Electromedicina E1"
  },
  {
    sku: "IGC-CIV-006",
    nombre: "Mortero Estructural Tixotrópico Modificado c/ Polímeros (Saco 25 Kg)",
    categoria: "Obras Civiles y Acabados Clínicos",
    unidad: "Kg",
    costoUnitarioUsd: 38.00,
    stockActual: 12,
    stockMinimo: 4,
    proveedor: "Sika Venezuela / Procura Civil",
    ubicacionAlmacen: "Depósito Obras Civiles D1"
  }
];

const PERSONAL_SEMILLA_IGC = [
  {
    nombre: "Ing. Deivy Meléndez",
    cedula: "V-21.000.000",
    especialidad: "Coordinación e Ingeniería Clínica",
    cargo: "Presidente y Director de Proyectos Hospitalarios / Civiles",
    telefono: "0414-0000000",
    costoHoraUsd: 35.00,
    disponibilidad: "Disponible"
  },
  {
    nombre: "Ing. Jesús Díaz",
    cedula: "V-18.500.000",
    especialidad: "Climatización Hospitalaria HVAC",
    cargo: "Director de Ingeniería Mecánica y Redes de Gases",
    telefono: "0414-1111111",
    costoHoraUsd: 30.00,
    disponibilidad: "Disponible"
  },
  {
    nombre: "Ing. Jesús Ramos",
    cedula: "V-19.200.000",
    especialidad: "Electromecánica y Tableros",
    cargo: "Director de Confiabilidad y Mantenimiento Industrial",
    telefono: "0412-2222222",
    costoHoraUsd: 30.00,
    disponibilidad: "Disponible"
  },
  {
    nombre: "Sup. Jonathan Montilla",
    cedula: "V-20.100.000",
    especialidad: "Gases Medicinales NFPA 99",
    cargo: "Supervisor Técnico de Operaciones Clínicas",
    telefono: "0416-3333333",
    costoHoraUsd: 20.00,
    disponibilidad: "En Campo / Asignado"
  }
];

export const seedCatalogoRecursosIGC = async () => {
  try {
    const [actualesRep, actualesPer] = await Promise.all([
      getRepuestos(),
      getPersonal()
    ]);

    const skusExistentes = new Set(actualesRep.map((r) => (r.sku || "").toUpperCase()));
    for (const item of REPUESTOS_SEMILLA_IGC) {
      if (!skusExistentes.has(item.sku.toUpperCase())) {
        await createRepuesto(item);
      }
    }

    const nombresExistentes = new Set(actualesPer.map((p) => (p.nombre || "").toLowerCase()));
    for (const persona of PERSONAL_SEMILLA_IGC) {
      if (!nombresExistentes.has(persona.nombre.toLowerCase())) {
        await createPersonal(persona);
      }
    }

    return true;
  } catch (error) {
    console.error("Error sembrando catálogo inicial de recursos:", error);
    throw error;
  }
};

// =========================================================
// 4. ALIAS EN INGLÉS (Compatibilidad con OTs, App y Alertas)
// =========================================================
export const saveSparePart = createRepuesto;
export const getSpareParts = getRepuestos;
export const updateSparePart = updateRepuesto;
export const deleteSparePart = deleteRepuesto;

export const saveStaffMember = createPersonal;
export const getStaffMembers = getPersonal;
export const updateStaffMember = updatePersonal;
export const deleteStaffMember = deletePersonal;