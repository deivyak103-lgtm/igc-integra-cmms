from fpdf import FPDF
import os

class PDF(FPDF):
    def __init__(self, ot_id):
        super().__init__()
        self.ot_id = ot_id

    def header(self):
        # 1. Logo de la empresa
        logo_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "logo_igc.png")
        try:
            self.image(logo_path, 10, 8, 35)
        except Exception:
            try:
                self.image("logo_igc.png", 10, 8, 35)
            except Exception:
                pass 
        
        # 2. RIF bajo el logo
        self.set_xy(6, 24)
        self.set_font("helvetica", "B", 8)
        self.set_text_color(50, 50, 50)
        self.cell(35, 4, "RIF: J-507899632", align="C")

        # 3. Encabezado Central (Departamento)
        self.set_xy(50, 12)
        self.set_font("helvetica", "B", 12)
        self.set_text_color(40, 40, 40) # GRIS CARBÓN ELEGANTE
        self.cell(110, 6, "DEPARTAMENTO DE INGENIERIA CLINICA", border=0, align="C")
        
        self.set_xy(50, 18)
        self.set_font("helvetica", "", 9)
        self.set_text_color(80, 80, 80)
        self.cell(110, 5, "Mantenimiento Preventivo, Correctivo y Adecuaciones", border=0, align="C")
        
        self.set_xy(50, 23)
        self.cell(110, 5, "Caracas, Venezuela", border=0, align="C")

        # 4. Cuadro de Orden de Trabajo (Derecha)
        self.set_xy(160, 12)
        self.set_fill_color(50, 50, 50) # GRIS CARBÓN
        self.set_text_color(255, 255, 255)
        self.set_font("helvetica", "B", 10)
        self.cell(40, 6, "ORDEN DE SERVICIO", border=0, align="C", fill=True)
        
        self.set_xy(160, 18)
        self.set_text_color(180, 0, 0) # ROJO SOBRIO
        self.set_font("helvetica", "B", 12)
        self.cell(40, 10, f"Nro: {self.ot_id}", border=1, align="C")
        
        self.set_y(48) 

    def footer(self):
        self.set_y(-20)
        self.set_font("helvetica", "B", 9)
        self.set_text_color(40, 40, 40)
        self.cell(0, 5, "IGC INTEGRA, C.A. - Excelencia en Mantenimiento Hospitalario", align="C", ln=True)
        self.set_font("helvetica", "I", 8)
        self.set_text_color(100, 100, 100)
        self.cell(0, 5, f"Pagina {self.page_no()}/{{nb}}", align="C")


def generate_ot_pdf(ot, total_mat, total_mo):
    pdf = PDF(ot_id=f"{ot.id:04d}")
    pdf.alias_nb_pages()
    pdf.add_page()
    
    # --- NUEVA PALETA DE COLORES INDUSTRIAL ---
    COLOR_ENCABEZADO = (50, 50, 50) # Gris Carbón
    COLOR_FONDO = (245, 245, 245)   # Gris muy claro
    
    # --- SECCIÓN 1: CLIENTE Y UBICACIÓN ---
    pdf.set_font("helvetica", "B", 10)
    pdf.set_fill_color(*COLOR_ENCABEZADO)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 7, " 1. INFORMACION DE LA INSTITUCION", border=1, fill=True, ln=True)
    
    pdf.set_text_color(0, 0, 0)
    pdf.set_fill_color(*COLOR_FONDO)
    
    # Extraer datos de la clínica de la Base de Datos
    sede = ot.clinic
    sede_name = sede.name if sede else "No asignada"
    sede_rif = sede.rif if sede and sede.rif else "N/A"
    sede_address = sede.address if sede and sede.address else "N/A"
    # Cambiamos contact_info por phone
    sede_contact = sede.phone if sede and sede.phone else "N/A"

    # Fila 1: Institución y RIF
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(40, 7, " Empresa / Clinica:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(90, 7, f" {sede_name}", border=1)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(15, 7, " RIF:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(45, 7, f" {sede_rif}", border=1, ln=True)

    # Fila 2: Dirección Comercial
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(40, 7, " Direccion:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(150, 7, f" {sede_address}", border=1, ln=True)

    # Fila 3: Contacto y Área Exacta
    ubicacion_equipo = ot.equipment.location.name if ot.equipment and ot.equipment.location else "No especificada"
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(40, 7, " Contacto / Telf:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(90, 7, f" {sede_contact}", border=1)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(20, 7, " Area Exacta:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(40, 7, f" {ubicacion_equipo}", border=1, ln=True)

    # --- SECCIÓN 2: DETALLES DEL EQUIPO Y SERVICIO ---
    pdf.ln(4)
    pdf.set_font("helvetica", "B", 10)
    pdf.set_fill_color(*COLOR_ENCABEZADO)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 7, " 2. DETALLES DEL EQUIPO Y SERVICIO", border=1, fill=True, ln=True)
    
    pdf.set_text_color(0, 0, 0)
    pdf.set_fill_color(*COLOR_FONDO)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(40, 7, " Equipo Afectado:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    equipo_name = f"[{ot.equipment.tag}] {ot.equipment.name}" if ot.equipment else "Infraestructura General"
    pdf.cell(150, 7, f" {equipo_name}", border=1, ln=True)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(40, 7, " Motivo / Titulo OT:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(150, 7, f" {ot.title}", border=1, ln=True)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(40, 7, " Tipo y Prioridad:", border=1, fill=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(150, 7, f" {ot.ot_type}  |  Prioridad: {ot.priority}", border=1, ln=True)

    # --- SECCIÓN 3: DESCRIPCIÓN TÉCNICA ---
    pdf.ln(4)
    pdf.set_font("helvetica", "B", 10)
    pdf.set_fill_color(*COLOR_ENCABEZADO)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 7, " 3. DESCRIPCION TECNICA DE LA INTERVENCION", border=1, fill=True, ln=True)
    
    pdf.set_text_color(0, 0, 0)
    pdf.set_font("helvetica", "", 9)
    descripcion = ot.description if ot.description else "Sin detalles adicionales registrados."
    pdf.multi_cell(0, 6, f" {descripcion}\n", border=1)
    
    # --- SECCIÓN 4: RECURSOS UTILIZADOS ---
    pdf.ln(2)
    pdf.set_font("helvetica", "B", 10)
    pdf.set_fill_color(*COLOR_ENCABEZADO)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 7, " 4. RECURSOS Y MANO DE OBRA ASIGNADA", border=1, fill=True, ln=True)
    
    pdf.set_text_color(0, 0, 0)
    pdf.set_font("helvetica", "B", 9)
    pdf.set_fill_color(*COLOR_FONDO)
    pdf.cell(95, 6, " Personal Tecnico Responsable", border=1, fill=True)
    pdf.cell(95, 6, " Materiales / Repuestos Utilizados", border=1, fill=True, ln=True)
    
    pdf.set_font("helvetica", "", 9)
    tecnicos = [f" - {l.labor.name} ({l.hours_worked} hrs)" for l in ot.logged_labor] if ot.logged_labor else [" - Ninguno registrado"]
    materiales = [f" - {p.quantity}x {p.spare_part.name}" for p in ot.used_parts] if ot.used_parts else [" - Ninguno registrado"]
    
    max_lines = max(len(tecnicos), len(materiales))
    for i in range(max_lines):
        t_text = tecnicos[i] if i < len(tecnicos) else ""
        m_text = materiales[i] if i < len(materiales) else ""
        pdf.cell(95, 6, t_text, border="LR")
        pdf.cell(95, 6, m_text, border="LR", ln=True)
    pdf.cell(190, 0, "", border="T", ln=True)

    # --- SECCIÓN 5: FIRMAS DE CONFORMIDAD ---
    pdf.ln(15)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(15, 10, "", border=0)
    pdf.cell(70, 10, "_________________________________", align="C")
    pdf.cell(20, 10, "", border=0)
    pdf.cell(70, 10, "_________________________________", align="C", ln=True)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(15, 5, "", border=0)
    pdf.cell(70, 5, "Firma del Tecnico IGC Integra", align="C")
    pdf.cell(20, 5, "", border=0)
    pdf.cell(70, 5, "Conformidad de la Institucion", align="C", ln=True)

    pdf.set_font("helvetica", "", 8)
    pdf.set_text_color(100, 100, 100)
    pdf.cell(15, 5, "", border=0)
    pdf.cell(70, 5, "C.I / Nombre:", align="C")
    pdf.cell(20, 5, "", border=0)
    pdf.cell(70, 5, "Nombre, Firma y Sello", align="C", ln=True)
    
    return bytes(pdf.output())

def generate_proposal_pdf(proposal, clinic):
    pdf = FPDF()
    pdf.add_page()
    
    # --- ENCABEZADO SUPERIOR ---
    logo_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "logo_igc.png")
    try: pdf.image(logo_path, 10, 8, 40)
    except: pass
    
    pdf.set_xy(10, 25)
    pdf.set_font("helvetica", "B", 8)
    pdf.cell(40, 5, "RIF: J-507899632", align="L")
    
    # Título Central
    pdf.set_xy(70, 15)
    pdf.set_font("helvetica", "B", 16)
    pdf.set_text_color(26, 54, 93) # Azul corporativo
    pdf.cell(50, 10, "PROPUESTA", align="C")
    
    # Cuadro Superior Derecho
    pdf.set_xy(135, 10)
    pdf.set_font("helvetica", "B", 9)
    pdf.set_text_color(0, 0, 0)
    pdf.cell(65, 6, f"Fecha: {proposal.created_at.strftime('%d/%m/%Y')}", border="LTR", align="L", ln=True)
    pdf.set_x(135)
    pdf.cell(65, 6, f"At'n: {proposal.attention_to}", border="LR", align="L", ln=True)
    pdf.set_x(135)
    pdf.cell(65, 6, "Mantenimiento Técnico", border="LBR", align="L", ln=True)
    
    pdf.set_x(135)
    pdf.set_text_color(26, 54, 93)
    pdf.cell(65, 6, "Oferta N°:", border="LTR", align="L", ln=True)
    pdf.set_x(135)
    pdf.set_font("helvetica", "B", 10)
    pdf.cell(65, 6, f"      {proposal.offer_number}", border="LBR", align="C")
    
    # --- CUADRO DEL CLIENTE ---
    pdf.set_y(40)
    pdf.set_text_color(0, 0, 0)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(110, 5, "Señores:", border="LTR", ln=True)
    pdf.set_font("helvetica", "B", 10)
    pdf.cell(110, 5, f"{clinic.name.upper()}", border="LR", ln=True)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(110, 5, f"Rif: {clinic.rif}", border="LR", ln=True)
    
    # Dirección (puede ser larga, simulamos multi_cell manual o acortamos)
    direccion = clinic.address if clinic.address else ""
    pdf.cell(110, 5, f"{direccion[:60]}", border="LR", ln=True)
    if len(direccion) > 60:
        pdf.cell(110, 5, f"{direccion[60:120]}", border="LR", ln=True)
        
    pdf.set_font("helvetica", "B", 9)
    telefono = clinic.phone if clinic.phone else "No registrado"
    correo = clinic.emails if clinic.emails else "No registrado"
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(110, 5, f"Telefonos: {telefono}", border="LR", ln=True)
    pdf.cell(110, 5, f"E-mail: {correo}", border="LBR", ln=True)
    
    # --- INTRODUCCIÓN ---
    pdf.ln(5)
    pdf.set_font("helvetica", "", 10)
    pdf.cell(0, 5, "Estimados Señores,", ln=True)
    pdf.cell(0, 5, f"Nos complace presentarles nuestra oferta ({proposal.intro_text}):", ln=True)
    pdf.ln(2)
    
    # --- TABLA DE PARTIDAS ---
    # Cabeceras
    pdf.set_fill_color(220, 230, 241) # Azul claro excel
    pdf.set_font("helvetica", "B", 9)
    pdf.cell(10, 8, "N°", border=1, align="C", fill=True)
    pdf.cell(25, 8, "Cod.", border=1, align="C", fill=True)
    pdf.cell(15, 8, "Cant.", border=1, align="C", fill=True)
    pdf.cell(95, 8, "Descripcion", border=1, align="C", fill=True)
    pdf.cell(25, 8, "P.Unitario", border=1, align="C", fill=True)
    pdf.cell(20, 8, "Total", border=1, align="C", fill=True, ln=True)
    
    # Filas
    pdf.set_font("helvetica", "", 8)
    subtotal = 0
    for idx, item in enumerate(proposal.items, 1):
        total_item = item.quantity * item.unit_price
        subtotal += total_item
        
        # Para descripción larga
        y_antes = pdf.get_y()
        pdf.set_x(60) # Columna de descripción
        pdf.multi_cell(95, 5, item.description, border=1)
        y_despues = pdf.get_y()
        altura_fila = y_despues - y_antes
        
        # Dibujar las otras celdas con la misma altura
        pdf.set_xy(10, y_antes)
        pdf.cell(10, altura_fila, str(idx), border=1, align="C")
        pdf.cell(25, altura_fila, item.code, border=1, align="C")
        pdf.cell(15, altura_fila, str(item.quantity), border=1, align="C")
        pdf.set_xy(155, y_antes)
        pdf.cell(25, altura_fila, f"$ {item.unit_price:,.2f}", border=1, align="R")
        pdf.cell(20, altura_fila, f"$ {total_item:,.2f}", border=1, align="R", ln=True)

    # --- CÁLCULOS FINALES ---
    desc = subtotal * (proposal.discount_pct / 100)
    sub_b = subtotal - desc
    iva = sub_b * (proposal.tax_pct / 100)
    total_gen = sub_b + iva
    
    pdf.set_font("helvetica", "", 9)
    pdf.cell(145, 6, "", border=0)
    pdf.cell(25, 6, 'Sub-Total "a":', border=1, align="R")
    pdf.cell(20, 6, f"${subtotal:,.2f}", border=1, align="R", ln=True)
    
    pdf.cell(145, 6, "", border=0)
    pdf.cell(25, 6, f'Descuento ({proposal.discount_pct}%):', border=1, align="R")
    pdf.cell(20, 6, f"${desc:,.2f}", border=1, align="R", ln=True)
    
    pdf.set_font("helvetica", "B", 9)
    pdf.set_draw_color(0, 150, 0) # Borde verde como en la foto
    pdf.set_line_width(0.5)
    pdf.cell(145, 6, "", border=1) # Caja verde vacía a la izquierda
    pdf.cell(25, 6, 'Sub-Total "b":', border=1, align="R")
    pdf.cell(20, 6, f"${sub_b:,.2f}", border=1, align="R", ln=True)
    
    pdf.set_draw_color(0, 0, 0) # Volver a negro
    pdf.set_line_width(0.2)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(145, 6, "", border=0)
    pdf.cell(25, 6, f'{proposal.tax_pct}% IVA:', border=1, align="R")
    pdf.cell(20, 6, f"${iva:,.2f}", border=1, align="R", ln=True)
    
    pdf.set_font("helvetica", "B", 10)
    pdf.cell(145, 6, "", border=0)
    pdf.cell(25, 6, 'Total General:', border=1, align="R")
    pdf.cell(20, 6, f"${total_gen:,.2f}", border=1, align="R", ln=True)
    
    # --- FOOTER LEGAL (DINÁMICO) ---
    pdf.ln(5)
    pdf.set_font("helvetica", "", 8)
    
    # Extraemos las condiciones que escribiste en la web
    condiciones_texto = proposal.conditions if getattr(proposal, "conditions", None) else "Condiciones no especificadas."
    
    # multi_cell envuelve el texto automáticamente y procesa los saltos de línea (\n)
    pdf.multi_cell(0, 5, condiciones_texto, border=1, align="L")
    
    return bytes(pdf.output())
    