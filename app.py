import streamlit as st
import pandas as pd
import plotly.express as px
from database import init_db, SessionLocal
import models
import reports
from datetime import datetime, timedelta
import os

# ==========================================
# CONFIGURACIÓN E INICIALIZACIÓN
# ==========================================
st.set_page_config(page_title="IGC Integra - CMMS", layout="wide", page_icon="⚙️")
init_db()

# Verificador inteligente del logo
LOGO_PATH = "logo_igc.png"
HAS_LOGO = os.path.exists(LOGO_PATH)

def get_db():
    db = SessionLocal()
    try: return db
    finally: db.close()

def go_to(page):
    """Función maestra de navegación para el Bento Box"""
    st.session_state.current_page = page

def main():
    db = get_db()
    
    # ==========================================
    # VARIABLES DE SESIÓN (LOGIN Y NAVEGACIÓN)
    # ==========================================
    if "logged_in" not in st.session_state:
        st.session_state.logged_in = False
        st.session_state.role = None
        st.session_state.username = None
        st.session_state.user_email = None
    
    if "current_page" not in st.session_state:
        st.session_state.current_page = "Inicio"

    # ==========================================
    # PANTALLA DE LOGIN (MODERNA Y CORPORATIVA)
    # ==========================================
    if not st.session_state.logged_in:
        col1, col2, col3 = st.columns([1, 2, 1])
        with col2:
            st.write("")
            st.write("")
            if HAS_LOGO:
                c_logo1, c_logo2, c_logo3 = st.columns([1, 2, 1])
                with c_logo2: st.image(LOGO_PATH, use_container_width=True)
            else:
                st.markdown("<h1 style='text-align: center; color: #1E3A8A;'>⚙️ IGC Integra</h1>", unsafe_allow_html=True)
                
            st.markdown("<h4 style='text-align: center; color: gray;'>Sistema de Gestión y Control Financiero</h4>", unsafe_allow_html=True)
            st.divider()
            
            with st.form("login_form"):
                user = st.text_input("👤 Usuario", placeholder="Ej: admin o deivy.melendez")
                pwd = st.text_input("🔑 Contraseña", type="password")
                submit = st.form_submit_button("Ingresar al Sistema", type="primary", use_container_width=True)
                
                if submit:
                    db_user = db.query(models.User).filter_by(username=user, password=pwd, is_active=True).first()
                    if db_user:
                        st.session_state.logged_in = True
                        st.session_state.role = db_user.role
                        st.session_state.username = db_user.username
                        st.session_state.user_email = db_user.email
                        st.rerun()
                    elif user == "admin" and pwd == "admin123":
                        st.session_state.logged_in = True
                        st.session_state.role = "Admin"
                        st.session_state.username = "Admin Maestro"
                        st.session_state.user_email = "gerencia@igcintegra.com"
                        st.rerun()
                    else:
                        st.error("❌ Credenciales incorrectas o usuario inactivo.")
        return 
    
    # ==========================================
    # MENÚ LATERAL (BARRA DE NAVEGACIÓN RÁPIDA)
    # ==========================================
    if HAS_LOGO: st.sidebar.image(LOGO_PATH, use_container_width=True)
    else: st.sidebar.title("⚙️ IGC Integra")
        
    st.sidebar.caption(f"👤 **{st.session_state.username}** | 🛡️ {st.session_state.role}")
    st.sidebar.divider()
    
    st.sidebar.button("🏠 Panel Principal", on_click=go_to, args=("Inicio",), use_container_width=True)
    
    st.sidebar.markdown("**🏥 Gestión de Activos**")
    st.sidebar.button("🏢 Sede e Inmuebles", on_click=go_to, args=("Localización",), use_container_width=True)
    st.sidebar.button("🗃️ Equipos", on_click=go_to, args=("Equipos",), use_container_width=True)
    
    st.sidebar.markdown("**🛠️ Mantenimiento**")
    st.sidebar.button("📋 Órdenes de Trabajo", on_click=go_to, args=("OTs",), use_container_width=True)
    st.sidebar.button("📅 Planes de Mant.", on_click=go_to, args=("Planes",), use_container_width=True)
    st.sidebar.button("🔔 Alertas Preventivas", on_click=go_to, args=("Alertas",), use_container_width=True)
    
    st.sidebar.markdown("**📦 Recursos**")
    st.sidebar.button("📦 Repuestos", on_click=go_to, args=("Repuestos",), use_container_width=True)
    st.sidebar.button("👷 Personal", on_click=go_to, args=("Personal",), use_container_width=True)
    
    if st.session_state.role == "Admin":
        st.sidebar.markdown("**💼 Gerencia**")
        st.sidebar.button("💵 Presupuestos", on_click=go_to, args=("Presupuestos",), use_container_width=True)
        st.sidebar.button("📊 Finanzas", on_click=go_to, args=("Finanzas",), use_container_width=True)
        st.sidebar.button("👥 Usuarios", on_click=go_to, args=("Usuarios",), use_container_width=True)

    st.sidebar.divider()
    if st.sidebar.button("🚪 Cerrar Sesión", type="primary", use_container_width=True):
        st.session_state.logged_in = False
        st.session_state.role = None
        st.session_state.username = None
        st.session_state.user_email = None
        st.session_state.current_page = "Inicio"
        st.rerun()

    # ==========================================
    # PANTALLA CERO: BENTO BOX (DASHBOARD INICIAL)
    # ==========================================
    if st.session_state.current_page == "Inicio":
        st.markdown("<h2 style='color: #1E3A8A; font-weight: 800;'>🏠 Panel de Control Principal</h2>", unsafe_allow_html=True)
        st.markdown("Selecciona el módulo con el que deseas trabajar hoy.")
        st.write("")
        st.write("")
        
        c1, c2, c3, c4 = st.columns(4)
        with c1:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>🏢</h1><h4 style='text-align:center; color:#1E3A8A;'>Inmuebles</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b1", on_click=go_to, args=("Localización",), use_container_width=True)
        with c2:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>🗃️</h1><h4 style='text-align:center; color:#1E3A8A;'>Equipos</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b2", on_click=go_to, args=("Equipos",), use_container_width=True)
        with c3:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>📋</h1><h4 style='text-align:center; color:#1E3A8A;'>Órdenes (OT)</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b3", on_click=go_to, args=("OTs",), use_container_width=True)
        with c4:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>📅</h1><h4 style='text-align:center; color:#1E3A8A;'>Planes Mant.</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b4", on_click=go_to, args=("Planes",), use_container_width=True)

        st.write("")
        c5, c6, c7, c8 = st.columns(4)
        with c5:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>🔔</h1><h4 style='text-align:center; color:#1E3A8A;'>Alertas</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b5", on_click=go_to, args=("Alertas",), use_container_width=True)
        with c6:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>📦</h1><h4 style='text-align:center; color:#1E3A8A;'>Repuestos</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b6", on_click=go_to, args=("Repuestos",), use_container_width=True)
        with c7:
            with st.container(border=True):
                st.markdown("<h1 style='text-align:center;'>👷</h1><h4 style='text-align:center; color:#1E3A8A;'>Personal</h4>", unsafe_allow_html=True)
                st.button("Acceder", key="b7", on_click=go_to, args=("Personal",), use_container_width=True)
        
        if st.session_state.role == "Admin":
            with c8:
                with st.container(border=True):
                    st.markdown("<h1 style='text-align:center;'>💼</h1><h4 style='text-align:center; color:#1E3A8A;'>Finanzas</h4>", unsafe_allow_html=True)
                    st.button("Acceder", key="b8", on_click=go_to, args=("Finanzas",), use_container_width=True)
        else:
            with c8:
                with st.container(border=True):
                    st.markdown("<h1 style='text-align:center;'>🔒</h1><h4 style='text-align:center; color:gray;'>Acceso Dng.</h4>", unsafe_allow_html=True)
                    st.button("Bloqueado", key="b8", disabled=True, use_container_width=True)

   # ==========================================
    # MÓDULO 1: LOCALIZACIÓN / INMUEBLES (BIM-LITE)
    # ==========================================
    elif st.session_state.current_page == "Localización":
        import io # Importante para generar el archivo Excel en memoria
        
        if "selected_clinic_id" not in st.session_state:
            st.session_state.selected_clinic_id = None

        # --- PANTALLA 1: PORTAFOLIO DE SEDES ---
        if st.session_state.selected_clinic_id is None:
            st.title("🏢 Portafolio de Sedes")
            st.markdown("---")
            
            with st.expander("➕ REGISTRAR NUEVA SEDE / CLÍNICA", expanded=False):
                with st.form("form_clinic", clear_on_submit=True):
                    col_c1, col_c2 = st.columns(2)
                    c_code = col_c1.text_input("Código de Cliente")
                    clinic_name = col_c2.text_input("Nombre de la Sede/Clínica *")
                    c_rif = col_c1.text_input("RIF Institucional")
                    c_address = col_c2.text_area("Dirección Comercial")
                    
                    st.markdown("##### Contactos Técnicos")
                    ct1, ct2 = st.columns(2)
                    c_tech1 = ct1.text_input("Contacto Técnico 1 (Nombre y Teléfono)")
                    c_tech2 = ct2.text_input("Contacto Técnico 2 (Nombre y Teléfono)")
                    
                    st.markdown("##### Contactos Administrativos")
                    ca1, ca2 = st.columns(2)
                    c_admin1 = ca1.text_input("Contacto Administrativo 1 (Nombre y Teléfono)")
                    c_admin2 = ca2.text_input("Contacto Administrativo 2 (Nombre y Teléfono)")
                    
                    if st.form_submit_button("Guardar Sede", type="primary") and clinic_name:
                        db.add(models.Clinic(
                            client_code=c_code.strip(), name=clinic_name.strip(), rif=c_rif.strip(), 
                            address=c_address.strip(), tech_contact_1=c_tech1.strip(), tech_contact_2=c_tech2.strip(),
                            admin_contact_1=c_admin1.strip(), admin_contact_2=c_admin2.strip()
                        ))
                        db.commit()
                        st.rerun()

            clinicas = db.query(models.Clinic).all()
            if not clinicas:
                st.info("No tienes sedes registradas. Agrega tu primera sede en el botón superior.")
            else:
                st.subheader("Selecciona una sede para configurar sus espacios:")
                cols = st.columns(4)
                for i, c in enumerate(clinicas):
                    with cols[i % 4]:
                        with st.container(border=True):
                            st.markdown("<h1 style='text-align:center; font-size:50px;'>🏥</h1>", unsafe_allow_html=True)
                            st.markdown(f"<h4 style='text-align:center; color:#1E3A8A;'>{c.name}</h4>", unsafe_allow_html=True)
                            st.caption(f"<div style='text-align:center;'>Cód: {c.client_code}</div>", unsafe_allow_html=True)
                            if st.button("Configurar Espacios", key=f"btn_c_{c.id}", use_container_width=True):
                                st.session_state.selected_clinic_id = c.id
                                st.rerun()

        # --- PANTALLA 2: CONSTRUCTOR DE ESPACIOS (DRILL-DOWN) ---
        else:
            clinic = db.query(models.Clinic).get(st.session_state.selected_clinic_id)
            if not clinic:
                st.session_state.selected_clinic_id = None
                st.rerun()
                
            col_back, col_title = st.columns([1, 4])
            if col_back.button("⬅️ Volver al Portafolio"):
                st.session_state.selected_clinic_id = None
                st.rerun()
                
            st.title(f"🏥 {clinic.name}")
            st.markdown("---")
            
            tab_estr, tab_det = st.tabs(["🏗️ Arquitectura y Zonas", "📝 Información Administrativa"])
            
            with tab_estr:
                col_form, col_graph = st.columns([1, 2])
                locs = db.query(models.Location).filter_by(clinic_id=clinic.id).all()
                
                # Función para el menú desplegable indentado
                def build_tree_options(locations, parent_id=None, level=0):
                    options = {}
                    for loc in locations:
                        if loc.parent_id == parent_id:
                            indent = " " * level 
                            prefix = "🏢" if level == 0 else "↳ 🚪"
                            display_name = f"{indent}{prefix} {loc.name}"
                            options[display_name] = loc.id
                            options.update(build_tree_options(locations, loc.id, level + 1))
                    return options

                opc_padres = {"[ Nivel Principal / Crear Edificio o Torre ]": None}
                opc_padres.update(build_tree_options(locs))

                with col_form:
                    st.markdown("#### 1. Constructor de Zonas")
                    st.caption("Selecciona de qué lugar depende el nuevo espacio.")
                    
                    with st.form("form_loc", clear_on_submit=True):
                        sel_parent = st.selectbox("Depende de (Ubicación Padre):", list(opc_padres.keys()))
                        loc_name = st.text_input("Nombre del Nuevo Espacio *", placeholder="Ej: Piso 1, Consultorio 5...")
                        if st.form_submit_button("➕ Agregar Espacio", type="primary"):
                            if loc_name:
                                db.add(models.Location(clinic_id=clinic.id, parent_id=opc_padres[sel_parent], name=loc_name.strip()))
                                db.commit()
                                st.rerun()
                            else:
                                st.error("Ingresa el nombre del espacio.")
                                
                    # --- ELIMINAR ESPACIO CON SEGURO ANTI-DESASTRES ---
                    st.write("")
                    with st.expander("🗑️ Eliminar un espacio (Corrección)"):
                        if locs:
                            with st.form("form_del_loc"):
                                opc_borrar = {f"{'🏢' if not l.parent_id else '🚪'} {l.name}": l.id for l in locs}
                                loc_to_del = st.selectbox("Selecciona el espacio a borrar:", list(opc_borrar.keys()))
                                
                                if st.form_submit_button("❌ Eliminar Espacio"):
                                    id_borrar = opc_borrar[loc_to_del]
                                    hijos = db.query(models.Location).filter_by(parent_id=id_borrar).first()
                                    equipos_vinculados = db.query(models.Equipment).filter_by(location_id=id_borrar).first()
                                    
                                    if hijos:
                                        st.error("⚠️ No puedes borrar este espacio porque tiene sub-áreas dentro. Borra las sub-áreas primero.")
                                    elif equipos_vinculados:
                                        st.error("⚠️ No puedes borrar este espacio porque tiene equipos vinculados. Mueve los equipos a otra área primero.")
                                    else:
                                        obj = db.query(models.Location).get(id_borrar)
                                        db.delete(obj)
                                        db.commit()
                                        st.success("Espacio eliminado correctamente.")
                                        st.rerun()
                        else:
                            st.info("No hay espacios creados aún.")

                with col_graph:
                    st.markdown("#### 2. Esquema Arquitectónico Automático")
                    if not locs:
                        st.info("Agrega tu primera Torre o Edificio en el panel de la izquierda para ver el esquema.")
                    else:
                        # DIAGRAMA VERTICAL (TD)
                        mermaid_code = "graph TD;\n"
                        mermaid_code += "    classDef root fill:#1E3A8A,stroke:#fff,stroke-width:2px,color:#fff;\n"
                        mermaid_code += "    classDef node fill:#f0f2f6,stroke:#1E3A8A,stroke-width:1px,color:#000;\n"
                        
                        mermaid_code += f'    C{clinic.id}["🏥 {clinic.name}"]:::root;\n'
                        
                        for loc in locs:
                            node_id = f"L{loc.id}"
                            nombre_limpio = loc.name.replace('"', '').replace('(', '').replace(')', '')
                            if not loc.parent_id:
                                mermaid_code += f'    C{clinic.id} --> {node_id}["🏢 {nombre_limpio}"]:::node;\n'
                            else:
                                parent_id = f"L{loc.parent_id}"
                                mermaid_code += f'    {parent_id} --> {node_id}["🚪 {nombre_limpio}"]:::node;\n'
                                
                        st.markdown(f"```mermaid\n{mermaid_code}\n```")
                        
                        # --- EXPORTAR A EXCEL (SECUENCIA ORDENADA) ---
                        st.markdown("---")
                        st.markdown("#### 📥 Exportar Inventario de Espacios")
                        
                        # Algoritmo de jerarquía exacta para el Excel
                        def generate_excel_hierarchy(locations, parent_id=None, path=""):
                            rows = []
                            children = [l for l in locations if l.parent_id == parent_id]
                            for loc in children:
                                current_path = f"{path} ➔ {loc.name}" if path else loc.name
                                rows.append({
                                    "Nivel de Profundidad": current_path.count("➔") + 1,
                                    "Nombre del Espacio": loc.name,
                                    "Ruta Completa de Ubicación": current_path,
                                    "Pertenece a": path if path else "Sede Principal"
                                })
                                rows.extend(generate_excel_hierarchy(locations, loc.id, current_path))
                            return rows
                            
                        datos_excel = generate_excel_hierarchy(locs)
                        if datos_excel:
                            df_export = pd.DataFrame(datos_excel)
                            
                            # Usamos openpyxl para generar el archivo nativo .xlsx
                            buffer = io.BytesIO()
                            with pd.ExcelWriter(buffer, engine='openpyxl') as writer:
                                df_export.to_excel(writer, index=False, sheet_name='Estructura BIM')
                            
                            st.download_button(
                                label="📊 Descargar Estructura en Excel (.xlsx)",
                                data=buffer.getvalue(),
                                file_name=f"Estructura_{clinic.name.replace(' ', '_')}.xlsx",
                                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                                use_container_width=True
                            )

            with tab_det:
                st.markdown("#### Ficha Detallada de la Clínica")
                c_d1, c_d2 = st.columns(2)
                with c_d1:
                    st.write(f"**Código de Cliente:** {clinic.client_code}")
                    st.write(f"**RIF:** {clinic.rif}")
                    st.write(f"**Dirección Oficial:** {clinic.address}")
                with c_d2:
                    st.markdown("**Área Técnica:**")
                    st.write(f"- {clinic.tech_contact_1}")
                    st.write(f"- {clinic.tech_contact_2}")
                    st.markdown("**Área Administrativa (Pagos):**")
                    st.write(f"- {clinic.admin_contact_1}")
                    st.write(f"- {clinic.admin_contact_2}")

    # ==========================================
    # MÓDULO 2: EQUIPOS
    # ==========================================
    elif st.session_state.current_page == "Equipos":
        st.title("🗃️ Catálogo de Equipos")
        st.markdown("---")
        clinicas = db.query(models.Clinic).all()
        if not clinicas: 
            st.warning("Registra una Sede en 'Localización / Inmuebles' antes de agregar equipos.")
        else:
            with st.expander("➕ CREAR NUEVO EQUIPO", expanded=False):
                with st.form("form_equipment", clear_on_submit=True):
                    tab1, tab2, tab3 = st.tabs(["📑 Información relevante", "⚙️ Specs Técnicas", "📝 Notas y Enlaces"])
                    with tab1:
                        opc_clinicas = {c.name: c.id for c in clinicas}
                        c_a, c_b = st.columns(2)
                        sel_clinic = c_a.selectbox("Sede / Clínica *", list(opc_clinicas.keys()))
                        locs = db.query(models.Location).filter(models.Location.clinic_id == opc_clinicas[sel_clinic]).all()
                        opc_locs = {"Ninguna": None}
                        for loc in locs: opc_locs[loc.name] = loc.id
                        sel_loc = c_b.selectbox("Localización Física", list(opc_locs.keys()))
                        c1, c2 = st.columns(2)
                        eq_name = c1.text_input("Producto / Nombre *")
                        eq_tag = c2.text_input("Código TAG *")
                        c3, c4 = st.columns(2)
                        eq_capacity = c3.text_input("Capacidad")
                        eq_brand = c4.text_input("Marca")
                        eq_priority = st.selectbox("Prioridad", ["Alta", "Media", "Baja"])
                    with tab2: 
                        eq_specs = st.text_area("Datos técnicos (Mecánicos/Eléctricos):")
                    with tab3: 
                        eq_notes = st.text_area("Observaciones:")
                        eq_manual = st.text_input("Enlace Drive (Manuales/Fotos)")
                    if st.form_submit_button("✅ Guardar Equipo", type="primary"):
                        if eq_name and eq_tag:
                            db.add(models.Equipment(
                                clinic_id=opc_clinicas[sel_clinic], location_id=opc_locs[sel_loc], tag=eq_tag.strip().upper(), 
                                name=eq_name.strip().upper(), capacity=eq_capacity.strip(), brand=eq_brand.strip().upper(), 
                                priority=eq_priority, tech_specs=eq_specs, notes=eq_notes, blueprint_url=eq_manual 
                            ))
                            db.commit()
                            st.success("Equipo guardado.")
                            st.rerun()
                        else:
                            st.error("Los campos 'Producto / Nombre' y 'Código TAG' son obligatorios.")
            st.subheader("📋 Inventario Actual")
            equipos = db.query(models.Equipment).all()
            if equipos:
                st.dataframe(pd.DataFrame([{
                    "TAG": e.tag, "Equipo": e.name, "Marca": e.brand, "Sede": e.clinic.name if e.clinic else "", 
                    "Localización": e.location.name if e.location else "", "Prioridad": e.priority
                } for e in equipos]), use_container_width=True, hide_index=True)

    # ==========================================
    # MÓDULO 3: PLANES DE MANTENIMIENTO
    # ==========================================
    elif st.session_state.current_page == "Planes":
        st.title("📅 Planes de Mantenimiento")
        st.markdown("---")
        with st.expander("➕ CREAR NUEVO PLAN", expanded=False):
            with st.form("form_plan", clear_on_submit=True):
                col1, col2 = st.columns(2)
                plan_name = col1.text_input("Nombre del Plan *")
                equipos = db.query(models.Equipment).all()
                opc_eq = {"Genérico (Aplica a varios)": None}
                for e in equipos: opc_eq[f"[{e.tag}] {e.name}"] = e.id
                sel_eq = col2.selectbox("Vincular a Equipo Específico", list(opc_eq.keys()))
                
                st.markdown("**Lista de Tareas / Actividades**")
                df_base = pd.DataFrame(columns=["Parte", "Actividad", "Frecuencia (N°)", "Unidad", "Prioridad"])
                edited_df = st.data_editor(
                    df_base, num_rows="dynamic", use_container_width=True,
                    column_config={
                        "Frecuencia (N°)": st.column_config.NumberColumn("Frecuencia", min_value=1, step=1),
                        "Unidad": st.column_config.SelectboxColumn("Unidad", options=["Horas", "Días", "Semanas", "Meses"], required=True),
                        "Prioridad": st.column_config.SelectboxColumn("Prioridad", options=["Alta", "Media", "Baja"], required=True)
                    }
                )
                if st.form_submit_button("✅ Guardar Plan", type="primary"):
                    if plan_name:
                        nuevo_plan = models.MaintenancePlan(name=plan_name.strip(), equipment_id=opc_eq[sel_eq])
                        db.add(nuevo_plan)
                        db.flush() 
                        for index, row in edited_df.iterrows():
                            if pd.notna(row.get("Actividad")) and str(row.get("Actividad")).strip() != "":
                                db.add(models.MaintenanceActivity(
                                    plan_id=nuevo_plan.id, part=str(row.get("Parte", "")), activity=str(row.get("Actividad", "")), 
                                    frequency_value=row.get("Frecuencia (N°)"), frequency_unit=str(row.get("Unidad", "")), priority=str(row.get("Prioridad", ""))
                                ))
                        db.commit()
                        st.success("Plan guardado exitosamente.")
                        st.rerun()
                    else: st.error("El nombre del plan es obligatorio.")

        st.subheader("📋 Catálogo de Planes de Mantenimiento")
        planes = db.query(models.MaintenancePlan).all()
        if planes:
            st.dataframe(pd.DataFrame([{
                "ID": p.id, "Nombre del Plan": p.name, "Equipo Vinculado": p.equipment.name if p.equipment else "Genérico", "Total Tareas": len(p.activities)
            } for p in planes]), use_container_width=True, hide_index=True)

    # ==========================================
    # MÓDULO 3.1: ALERTAS PREVENTIVAS Y CORREOS
    # ==========================================
    elif st.session_state.current_page == "Alertas":
        st.title("🔔 Panel de Alertas Preventivas")
        st.markdown("---")
        planes = db.query(models.MaintenancePlan).all()
        if not planes: st.info("Crea tu primer Plan de Mantenimiento para activar el radar de alertas.")
        else:
            alertas, mes_actual_tareas = [], []
            for p in planes:
                min_days = 9999
                for act in p.activities:
                    dias = 0
                    val = act.frequency_value if act.frequency_value else 0
                    if act.frequency_unit == "Horas": dias = val / 24.0
                    elif act.frequency_unit == "Días": dias = val
                    elif act.frequency_unit == "Semanas": dias = val * 7
                    elif act.frequency_unit == "Meses": dias = val * 30
                    if 0 < dias < min_days: min_days = dias
                        
                estado, fecha_tope, dias_restantes = "🟢 Al Día", "No definida", 0
                if not p.last_executed_at:
                    estado, dias_restantes = "🔴 Urgente (Nunca ejecutado)", -999
                    mes_actual_tareas.append(f"URGENTE: {p.name} - Equipo: {p.equipment.name if p.equipment else 'Genérico'}")
                elif min_days != 9999:
                    next_date = p.last_executed_at + timedelta(days=min_days)
                    fecha_tope = next_date.strftime('%d/%m/%Y')
                    dias_restantes = (next_date - datetime.now()).days
                    if dias_restantes < 0: estado = "🔴 Vencido"
                    elif dias_restantes <= 7: estado = "🟡 Próximo a vencer"
                    else: estado = "🟢 Al Día"
                    if dias_restantes <= 30 and dias_restantes != -999:
                        mes_actual_tareas.append(f"Para el {fecha_tope}: {p.name} - Equipo: {p.equipment.name if p.equipment else 'Genérico'}")
                
                alertas.append({"ID_Oculto": p.id, "Plan de Mantenimiento": p.name, "Equipo": p.equipment.name if p.equipment else "Genérico", "Última Ejecución": p.last_executed_at.strftime('%d/%m/%Y') if p.last_executed_at else "Nunca", "Próximo Mantenimiento": fecha_tope, "Días Restantes": dias_restantes if dias_restantes != -999 else -1000, "Estado": estado})
            
            df_alertas = pd.DataFrame(alertas).sort_values(by="Días Restantes")
            st.dataframe(df_alertas.drop(columns=["ID_Oculto", "Días Restantes"]), use_container_width=True, hide_index=True)
            
            st.markdown("### 📝 Registrar Mantenimiento Realizado")
            opc_planes = {f"{a['Plan de Mantenimiento']} ({a['Equipo']})": a['ID_Oculto'] for a in alertas}
            if alertas:
                with st.form("form_reset_alert"):
                    col_sel, col_btn = st.columns([3, 1])
                    sel_plan = col_sel.selectbox("Seleccionar Plan Ejecutado", list(opc_planes.keys()))
                    if col_btn.form_submit_button("✅ Marcar como Ejecutado Hoy", type="primary"):
                        plan_obj = db.query(models.MaintenancePlan).get(opc_planes[sel_plan])
                        plan_obj.last_executed_at = datetime.now()
                        db.commit()
                        st.success("¡Plan actualizado! El semáforo ha vuelto a verde.")
                        st.rerun()
            
            if st.session_state.role == "Admin":
                st.markdown("---")
                st.markdown("### 📧 Generar Órdenes de Mantenimiento del Mes")
                if st.button("Generar Resumen Mensual"):
                    tecnicos = db.query(models.User).filter_by(role="Técnico", is_active=True).all()
                    correos_destino = [t.email for t in tecnicos if t.email]
                    if not correos_destino: st.error("No hay técnicos con correo electrónico registrado.")
                    elif not mes_actual_tareas: st.success("No hay mantenimientos programados para los próximos 30 días.")
                    else:
                        texto_correo = "Saludos Equipo Tecnico.%0A%0AEstas son las tareas de mantenimiento preventivo proyectadas para los proximos 30 dias:%0A%0A"
                        for tarea in mes_actual_tareas: texto_correo += f"- {tarea}%0A"
                        st.info(f"Se enviará un correo a: {','.join(correos_destino)}")
                        st.markdown(f'<a href="mailto:{",".join(correos_destino)}?subject=Mantenimientos Preventivos&body={texto_correo}" target="_blank"><button style="background-color:#1E3A8A; color:white; padding:10px 20px; border-radius:5px; border:none; cursor:pointer;">📨 Abrir en gestor de correos</button></a>', unsafe_allow_html=True)

    # ==========================================
    # MÓDULO 4: RECURSOS E INVENTARIO
    # ==========================================
    elif st.session_state.current_page == "Repuestos":
        st.title("📦 Catálogo de Repuestos")
        st.markdown("---")
        with st.form("form_parts", clear_on_submit=True):
            col1, col2, col3, col4 = st.columns(4)
            p_code = col1.text_input("Código *")
            p_name = col2.text_input("Descripción *")
            p_stock = col3.number_input("Stock Inicial", min_value=0.0)
            p_cost = col4.number_input("Costo Unitario ($)", min_value=0.0, step=0.1)
            if st.form_submit_button("Guardar Artículo", type="primary") and p_code and p_name:
                db.add(models.SparePart(code=p_code.strip(), name=p_name.strip(), stock=p_stock, unit_cost=p_cost))
                db.commit()
                st.rerun()
        st.subheader("Inventario Actual (Editable)")
        partes = db.query(models.SparePart).all()
        if partes:
            df_partes = pd.DataFrame([{"ID_Oculto": p.id, "Código": p.code, "Artículo": p.name, "Stock": p.stock, "Costo ($)": p.unit_cost} for p in partes])
            edited_df = st.data_editor(df_partes, use_container_width=True, hide_index=True, disabled=["Código", "Artículo", "Costo ($)"], column_config={"ID_Oculto": None})
            if st.button("💾 Guardar Cambios de Stock", type="primary"):
                for index, row in edited_df.iterrows():
                    part_obj = db.query(models.SparePart).get(row["ID_Oculto"])
                    if part_obj.stock != row["Stock"]: part_obj.stock = row["Stock"]
                db.commit()
                st.rerun()

    elif st.session_state.current_page == "Personal":
        st.title("👷 Catálogo de Personal")
        st.markdown("---")
        with st.form("form_labor", clear_on_submit=True):
            col1, col2, col3 = st.columns(3)
            l_name = col1.text_input("Nombre del Técnico *")
            l_spec = col2.text_input("Especialidad")
            l_rate = col3.number_input("Tarifa Hora ($)", min_value=0.0, step=1.0)
            if st.form_submit_button("Guardar Técnico", type="primary") and l_name:
                db.add(models.Labor(name=l_name.strip(), specialty=l_spec.strip(), hourly_rate=l_rate))
                db.commit()
                st.rerun()
        labor = db.query(models.Labor).all()
        if labor: st.dataframe(pd.DataFrame([{"Técnico": l.name, "Especialidad": l.specialty, "Tarifa ($)": l.hourly_rate} for l in labor]), use_container_width=True, hide_index=True)

    # ==========================================
    # MÓDULO 5: ÓRDENES DE TRABAJO
    # ==========================================
    elif st.session_state.current_page == "OTs":
        st.title("📋 Gestión de Órdenes de Trabajo")
        st.markdown("---")
        ots = db.query(models.WorkOrder).all()
        with st.expander("➕ CREAR NUEVA OT", expanded=False):
            with st.form("form_ot", clear_on_submit=True):
                col1, col2 = st.columns(2)
                ot_title = col1.text_input("Título de la Falla / Requerimiento *")
                clinicas = db.query(models.Clinic).all()
                opc_clin = {c.name: c.id for c in clinicas}
                sel_clin = col2.selectbox("Sede afectada *", list(opc_clin.keys())) if opc_clin else None
                col3, col4 = st.columns(2)
                equipos = db.query(models.Equipment).all()
                opc_eq = {"General (Sin equipo)": None}
                for e in equipos: opc_eq[f"[{e.tag}] {e.name}"] = e.id
                sel_eq = col3.selectbox("Equipo Afectado", list(opc_eq.keys()))
                ot_type = col4.selectbox("Tipo de Trabajo", ["Correctivo", "Adecuación", "Preventivo"])
                ot_desc = st.text_area("Descripción Detallada")
                ot_prio = st.selectbox("Prioridad", ["Alta", "Media", "Baja"])
                if st.form_submit_button("Generar OT", type="primary") and ot_title and sel_clin:
                    db.add(models.WorkOrder(title=ot_title.strip(), description=ot_desc.strip(), ot_type=ot_type, priority=ot_prio, clinic_id=opc_clin[sel_clin], equipment_id=opc_eq[sel_eq]))
                    db.commit()
                    st.rerun()

        opc_ots = {f"OT-{ot.id:04d}: {ot.title} ({ot.status})": ot.id for ot in ots}
        if opc_ots:
            st.subheader("🛠️ Panel de Control de OT")
            sel_ot_name = st.selectbox("Selecciona una OT:", list(opc_ots.keys()))
            active_ot = db.query(models.WorkOrder).get(opc_ots[sel_ot_name])
            c_est, c_cost = st.columns(2)
            with c_est:
                estados = ["1. Por Asignar", "2. Asignada", "3. En Progreso", "4. En Pausa", "5. Por Aprobar", "6. Cerrada"]
                new_status = st.selectbox("Estado del Trabajo", estados, index=estados.index(active_ot.status))
                if st.button("Actualizar Estado"):
                    active_ot.status = new_status
                    if new_status == "6. Cerrada": active_ot.closed_at = datetime.utcnow()
                    db.commit()
                    st.rerun()
                st.markdown("---")
                costo_mat = sum(p.quantity * p.cost_at_time for p in active_ot.used_parts)
                costo_mo = sum(l.hours_worked * l.rate_at_time for l in active_ot.logged_labor)
                st.download_button(label="📄 Descargar OT en PDF", data=reports.generate_ot_pdf(active_ot, costo_mat, costo_mo), file_name=f"OT_{active_ot.id:04d}.pdf", mime="application/pdf", type="secondary")
            with c_cost:
                st.markdown("##### 👷‍♂️ Asignar Mano de Obra")
                techs = db.query(models.Labor).all()
                if techs:
                    with st.form("f_mo", clear_on_submit=True):
                        t_sel = st.selectbox("Técnico", list({t.name: t.id for t in techs}.keys()))
                        t_hrs = st.number_input("Horas", min_value=0.5, step=0.5)
                        if st.form_submit_button("Cargar Horas"):
                            tech_obj = db.query(models.Labor).get({t.name: t.id for t in techs}[t_sel])
                            db.add(models.WorkOrderLabor(work_order_id=active_ot.id, labor_id=tech_obj.id, hours_worked=t_hrs, rate_at_time=tech_obj.hourly_rate))
                            db.commit()
                            st.rerun()
                else: st.info("⚠️ No hay técnicos registrados.")
                st.markdown("##### 📦 Asignar Materiales")
                parts = db.query(models.SparePart).filter(models.SparePart.stock > 0).all()
                if parts:
                    with st.form("f_mat", clear_on_submit=True):
                        p_sel = st.selectbox("Material", list({p.name: p.id for p in parts}.keys()))
                        p_qty = st.number_input("Cantidad", min_value=1.0, step=1.0)
                        if st.form_submit_button("Cargar Material"):
                            part_obj = db.query(models.SparePart).get({p.name: p.id for p in parts}[p_sel])
                            if part_obj.stock >= p_qty:
                                db.add(models.WorkOrderPart(work_order_id=active_ot.id, spare_part_id=part_obj.id, quantity=p_qty, cost_at_time=part_obj.unit_cost))
                                part_obj.stock -= p_qty
                                db.commit()
                                st.rerun()
                            else: st.error("Stock insuficiente.")
                else: st.info("⚠️ No hay repuestos con stock.")

    # ==========================================
    # MÓDULO 6: PRESUPUESTOS Y COBROS (SOLO ADMIN)
    # ==========================================
    elif st.session_state.current_page == "Presupuestos" and st.session_state.role == "Admin":
        st.title("💵 Presupuestos y Propuestas Comerciales")
        st.markdown("---")
        clinicas = db.query(models.Clinic).all()
        if not clinicas: st.warning("No hay clínicas registradas.")
        else:
            opc_clinicas = {c.name: c.id for c in clinicas}
            sel_clinic = st.selectbox("1. Selecciona la Clínica para Cotizar:", list(opc_clinicas.keys()))
            clinic_obj = db.query(models.Clinic).get(opc_clinicas[sel_clinic])
            
            st.subheader("📊 Análisis de Costos Internos (OTs de esta Clínica)")
            ots_clinica = db.query(models.WorkOrder).filter_by(clinic_id=clinic_obj.id).all()
            if ots_clinica:
                datos_costos = []
                for ot in ots_clinica:
                    c_mat = sum(p.quantity * p.cost_at_time for p in ot.used_parts)
                    c_mo = sum(l.hours_worked * l.rate_at_time for l in ot.logged_labor)
                    datos_costos.append({"OT": f"OT-{ot.id:04d}", "Título": ot.title, "Estado": ot.status, "Costo Materiales ($)": c_mat, "Costo M.O. ($)": c_mo, "Costo IGC Total ($)": c_mat + c_mo})
                st.dataframe(pd.DataFrame(datos_costos), use_container_width=True, hide_index=True)
            else: st.info("No hay OTs registradas para esta clínica.")

            with st.expander("✍️ CREAR NUEVA PROPUESTA COMERCIAL", expanded=True):
                count_props = db.query(models.Proposal).count() + 1
                siglas = "".join([w[0] for w in clinic_obj.name.split() if w.isalnum()])[:4].upper()
                auto_offer = f"P{count_props:03d}-{siglas}-{datetime.now().strftime('%m%y')}"
                auto_contact = clinic_obj.emails if clinic_obj.emails else ""
                opc_ots_clinica = {f"OT-{ot.id:04d} - {ot.title}": ot for ot in ots_clinica}
                ots_seleccionadas = st.multiselect("Vincular OTs como Partidas Automáticas:", list(opc_ots_clinica.keys()))
                
                with st.form("form_proposal", clear_on_submit=True):
                    c1, c2, c3 = st.columns(3)
                    p_offer = c1.text_input("Oferta N° *", value=auto_offer)
                    p_attn = c2.text_input("Atención a (Correos pre-cargados) *", value=auto_contact)
                    p_status = c3.selectbox("Estado", ["1. Cotizado", "2. Aprobado", "3. Facturado"])
                    p_intro = st.text_input("Texto de Introducción (Equipo a cotizar)", "Mantenimiento General")
                    st.markdown("**Detalle de Partidas (Ajusta los precios de venta)**")
                    
                    items_data = []
                    for sel in ots_seleccionadas:
                        ot = opc_ots_clinica[sel]
                        c_int = sum(p.quantity * p.cost_at_time for p in ot.used_parts) + sum(l.hours_worked * l.rate_at_time for l in ot.logged_labor)
                        items_data.append({"Código": f"OT-{ot.id:04d}", "Cant.": 1.0, "Descripción (Falla / Servicio)": f"Servicio Técnico: {ot.title}\n{ot.description}", "P. Unitario ($)": c_int * 1.4})
                    for _ in range(3): items_data.append({"Código": None, "Cant.": None, "Descripción (Falla / Servicio)": None, "P. Unitario ($)": None})
                        
                    edited_items = st.data_editor(pd.DataFrame(items_data), num_rows="dynamic", use_container_width=True)
                    c_desc, c_tax = st.columns(2)
                    p_desc = c_desc.number_input("Descuento Comercial (%)", min_value=0.0, max_value=100.0, value=0.0)
                    p_tax = c_tax.number_input("Impuesto IVA (%)", min_value=0.0, max_value=100.0, value=16.0)
                    
                    cond_default = "Los precios ofertados son: Dólares, Tasa BCV.\nColocar la Orden de Compra a nombre de: IGC INTEGRA, C.A\nValidez de la oferta: 5 Días.\nProcura: Inmediata | Tiempo Ejecución y puesta en marcha: 2 días\nCondiciones de Pago: 50% Anticipo con la Orden de compra, 50% con la Factura\nGarantía del servicio: 30 Días por mano de obra."
                    p_conds = st.text_area("Condiciones", value=cond_default, height=130, label_visibility="collapsed")
                    
                    if st.form_submit_button("💾 Guardar y Generar Propuesta", type="primary"):
                        if p_offer:
                            nueva_propuesta = models.Proposal(clinic_id=clinic_obj.id, offer_number=p_offer, attention_to=p_attn, intro_text=p_intro, discount_pct=p_desc, tax_pct=p_tax, status=p_status, conditions=p_conds)
                            db.add(nueva_propuesta)
                            db.flush()
                            for index, row in edited_items.iterrows():
                                if pd.notna(row.get("Descripción (Falla / Servicio)")) and str(row.get("Descripción (Falla / Servicio)")).strip() != "":
                                    db.add(models.ProposalItem(proposal_id=nueva_propuesta.id, code=str(row.get("Código", "S/N") or "S/N"), quantity=float(row.get("Cant.", 1.0) or 1.0), description=str(row.get("Descripción (Falla / Servicio)", "")), unit_price=float(row.get("P. Unitario ($)", 0.0) or 0.0)))
                            db.commit()
                            st.rerun()

            st.subheader("📑 Gestión de Propuestas y Cobranzas")
            propuestas = db.query(models.Proposal).filter_by(clinic_id=clinic_obj.id).all()
            for prop in propuestas:
                subtotal = sum(i.quantity * i.unit_price for i in prop.items)
                total_gen = (subtotal - (subtotal * (prop.discount_pct / 100))) * (1 + (prop.tax_pct / 100))
                deuda = total_gen - prop.amount_paid
                
                with st.container(border=True):
                    col_a, col_b = st.columns([3, 1])
                    with col_a:
                        st.markdown(f"**{prop.offer_number}** - {prop.intro_text}")
                        st.markdown(f"Valor Total: **${total_gen:,.2f}** | Estado: *{prop.status}*")
                        st.download_button(label="📄 Descargar PDF", data=reports.generate_proposal_pdf(prop, clinic_obj), file_name=f"Propuesta_{prop.offer_number}.pdf", mime="application/pdf", key=f"dl_{prop.id}")
                    with col_b:
                        st.markdown(f"💰 Cobrado: **${prop.amount_paid:,.2f}**")
                        if deuda > 0: st.markdown(f"🔴 Deuda: **${deuda:,.2f}**")
                        else: st.markdown("🟢 **PAGADO TOTAL**")
                        with st.popover("Registrar Pago"):
                            with st.form(f"pago_{prop.id}"):
                                monto_pago = st.number_input("Monto a registrar ($)", min_value=0.0, max_value=float(deuda) if deuda > 0 else 100000.0, value=float(deuda) if deuda > 0 else 0.0, step=10.0)
                                if st.checkbox("Aplicar 50% de anticipo automático"): monto_pago = total_gen * 0.50
                                nuevo_estado = st.selectbox("Cambiar Estado a:", ["1. Cotizado", "2. Aprobado", "3. Facturado", "4. Cobrado Total"], index=["1. Cotizado", "2. Aprobado", "3. Facturado", "4. Cobrado Total"].index(prop.status) if prop.status in ["1. Cotizado", "2. Aprobado", "3. Facturado", "4. Cobrado Total"] else 3)
                                if st.form_submit_button("Aplicar Pago"):
                                    prop_obj = db.query(models.Proposal).get(prop.id)
                                    prop_obj.amount_paid += monto_pago
                                    prop_obj.status = nuevo_estado
                                    db.commit()
                                    st.rerun()

    # ==========================================
    # MÓDULO 7: CONTROL FINANCIERO (SOLO ADMIN)
    # ==========================================
    elif st.session_state.current_page == "Finanzas" and st.session_state.role == "Admin":
        st.title("📊 Dashboard de Rentabilidad y Flujo de Caja")
        st.markdown("---")
        clinicas = db.query(models.Clinic).all()
        if not clinicas: st.info("No hay datos registrados en el sistema.")
        else:
            datos_rentabilidad = []
            tot_costos_reales = tot_ingresos_reales = tot_por_cobrar = 0
            
            for c in clinicas:
                propuestas_activas = db.query(models.Proposal).filter(models.Proposal.clinic_id == c.id, models.Proposal.status.in_(["2. Aprobado", "3. Facturado", "4. Cobrado Total"])).all()
                costo_sede, ingreso_sede, deuda_sede = 0, 0, 0
                for prop in propuestas_activas:
                    ids_ot = [int(item.code.split("-")[1]) for item in prop.items if str(item.code).startswith("OT-") and len(item.code.split("-")) > 1]
                    ots_vinculadas = db.query(models.WorkOrder).filter(models.WorkOrder.id.in_(ids_ot)).all()
                    
                    c_mat = sum(sum(p.quantity * p.cost_at_time for p in ot.used_parts) for ot in ots_vinculadas)
                    c_mo = sum(sum(l.hours_worked * l.rate_at_time for l in ot.logged_labor) for ot in ots_vinculadas)
                    costo_sede += (c_mat + c_mo)
                    ingreso_sede += prop.amount_paid
                    
                    subtotal = sum(i.quantity * i.unit_price for i in prop.items)
                    total_prop = (subtotal - (subtotal * prop.discount_pct / 100)) * (1 + (prop.tax_pct / 100))
                    deuda_sede += (total_prop - prop.amount_paid)
                
                tot_costos_reales += costo_sede
                tot_ingresos_reales += ingreso_sede
                tot_por_cobrar += deuda_sede
                if costo_sede > 0 or ingreso_sede > 0 or deuda_sede > 0:
                    datos_rentabilidad.extend([{"Sede": c.name, "Métrica": "1. Costo Operativo", "Monto ($)": costo_sede}, {"Sede": c.name, "Métrica": "2. Dinero en Caja (Cobrado)", "Monto ($)": ingreso_sede}, {"Sede": c.name, "Métrica": "3. Cuentas por Cobrar", "Monto ($)": deuda_sede}])
            
            if datos_rentabilidad:
                st.subheader("Flujo de Caja Global IGC Integra")
                col1, col2, col3, col4 = st.columns(4)
                col1.metric("Dinero en Caja (Ingresos)", f"${tot_ingresos_reales:,.2f}")
                col2.metric("Costos Operativos (Egresos)", f"${tot_costos_reales:,.2f}")
                col3.metric("Flujo Neto Actual", f"${tot_ingresos_reales - tot_costos_reales:,.2f}")
                col4.metric("Cuentas por Cobrar", f"${tot_por_cobrar:,.2f}", delta="Dinero en la calle", delta_color="off")
                st.markdown("---")
                st.plotly_chart(px.bar(pd.DataFrame(datos_rentabilidad), x="Sede", y="Monto ($)", color="Métrica", barmode="group", text_auto='.2s', color_discrete_sequence=["#d62728", "#2ca02c", "#ff7f0e"]), use_container_width=True)
            else: st.info("Registra anticipos y pagos en tus propuestas aprobadas para ver tu flujo de caja real.")

    # ==========================================
    # MÓDULO 8: GESTIÓN DE USUARIOS (SOLO ADMIN)
    # ==========================================
    elif st.session_state.current_page == "Usuarios" and st.session_state.role == "Admin":
        st.title("👥 Control de Acceso y Usuarios")
        st.markdown("---")
        with st.expander("➕ CREAR NUEVO USUARIO", expanded=False):
            with st.form("form_user"):
                u_name = st.text_input("Usuario (Login) *", placeholder="Ej. jose.tecnico")
                u_pwd = st.text_input("Contraseña *", type="password")
                u_role = st.selectbox("Nivel de Acceso", ["Técnico", "Admin"])
                u_email = st.text_input("Correo Electrónico (Para recibir notificaciones)")
                if st.form_submit_button("Crear Cuenta", type="primary"):
                    if u_name and u_pwd:
                        if db.query(models.User).filter_by(username=u_name).first(): st.error("⚠️ Este nombre de usuario ya existe.")
                        else:
                            db.add(models.User(username=u_name.strip(), password=u_pwd.strip(), role=u_role, email=u_email.strip()))
                            db.commit()
                            st.success(f"Usuario '{u_name}' creado exitosamente.")
                            st.rerun()
                    else: st.error("El usuario y contraseña son obligatorios.")
                        
        st.subheader("📋 Usuarios Registrados")
        usuarios = db.query(models.User).all()
        if usuarios:
            st.dataframe(pd.DataFrame([{"ID": u.id, "Usuario": u.username, "Rol": u.role, "Correo": u.email, "Estado": "Activo" if u.is_active else "Inactivo"} for u in usuarios]), use_container_width=True, hide_index=True)

if __name__ == "__main__":
    main()