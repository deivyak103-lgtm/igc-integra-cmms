from sqlalchemy import Column, Integer, String, Float, ForeignKey, Boolean, Text, DateTime
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime

# 1. SEDES / CLÍNICAS (Nivel Máximo)
class Clinic(Base):
    __tablename__ = 'clinics'
    id = Column(Integer, primary_key=True)
    client_code = Column(String(50))                 # NUEVO: Código de Cliente
    name = Column(String(150), nullable=False)
    rif = Column(String(50))
    address = Column(String(255))
    phone = Column(String(100))      
    emails = Column(String(255))     
    tech_contact_1 = Column(String(150))             # NUEVO: Contacto Técnico 1
    tech_contact_2 = Column(String(150))             # NUEVO: Contacto Técnico 2
    admin_contact_1 = Column(String(150))            # NUEVO: Contacto Admin 1
    admin_contact_2 = Column(String(150))            # NUEVO: Contacto Admin 2
    
    locations = relationship("Location", back_populates="clinic")
    equipment = relationship("Equipment", back_populates="clinic")

# 2. ÁRBOL DE LOCALIZACIONES / INMUEBLES
class Location(Base):
    __tablename__ = 'locations'
    id = Column(Integer, primary_key=True)
    clinic_id = Column(Integer, ForeignKey('clinics.id'))
    parent_id = Column(Integer, ForeignKey('locations.id'), nullable=True) 
    
    name = Column(String(150), nullable=False)
    cost_center = Column(String(100))
    notes = Column(Text)
    
    clinic = relationship("Clinic", back_populates="locations")
    children = relationship("Location")
    equipment = relationship("Equipment", back_populates="location")

# 3. CATÁLOGO DE EQUIPOS
class Equipment(Base):
    __tablename__ = 'equipment'
    id = Column(Integer, primary_key=True)
    clinic_id = Column(Integer, ForeignKey('clinics.id'))
    location_id = Column(Integer, ForeignKey('locations.id'), nullable=True)
    parent_equipment_id = Column(Integer, ForeignKey('equipment.id'), nullable=True) 
    
    tag = Column(String(50), unique=True, index=True) 
    name = Column(String(150), nullable=False)        
    capacity = Column(String(100))                    
    brand = Column(String(100))                       
    model = Column(String(100))                       
    serial_number = Column(String(100))               
    
    classification_1 = Column(String(100))
    classification_2 = Column(String(100))
    priority = Column(String(50))
    provider = Column(String(150))
    cost_center = Column(String(100))
    
    tech_specs = Column(Text) 
    notes = Column(Text)      
    image_url = Column(String(255)) 
    blueprint_url = Column(String(255)) 
    
    clinic = relationship("Clinic", back_populates="equipment")
    location = relationship("Location", back_populates="equipment")
    sub_equipment = relationship("Equipment") 
    
    # ¡LÍNEA AGREGADA CORRECTAMENTE AL EQUIPO! 👇
    maintenance_plans = relationship("MaintenancePlan", back_populates="equipment")

# 4. PLANES Y RUTINAS DE MANTENIMIENTO
class MaintenancePlan(Base):
    __tablename__ = 'maintenance_plans'
    id = Column(Integer, primary_key=True)
    name = Column(String(150), nullable=False)
    equipment_id = Column(Integer, ForeignKey('equipment.id'), nullable=True)
    last_executed_at = Column(DateTime, nullable=True) # NUEVO: Radar de última ejecución

    equipment = relationship("Equipment", back_populates="maintenance_plans")
    activities = relationship("MaintenanceActivity", back_populates="plan", cascade="all, delete-orphan")

# 5. PARTES Y ACTIVIDADES DEL PLAN
class MaintenanceActivity(Base):
    __tablename__ = 'maintenance_activities'
    id = Column(Integer, primary_key=True)
    plan_id = Column(Integer, ForeignKey('maintenance_plans.id'))
    
    part = Column(String(100))          
    activity = Column(String(200))      
    frequency_value = Column(Integer)   
    frequency_unit = Column(String(50)) 
    duration_hours = Column(Float)      
    priority = Column(String(50))       
    classification_1 = Column(String(100))
    requires_downtime = Column(Boolean, default=False) 
    
    plan = relationship("MaintenancePlan", back_populates="activities")

# 6. ÓRDENES DE TRABAJO (OT)
class WorkOrder(Base):
    __tablename__ = 'work_orders'
    id = Column(Integer, primary_key=True)
    clinic_id = Column(Integer, ForeignKey('clinics.id'))
    equipment_id = Column(Integer, ForeignKey('equipment.id'), nullable=True)
    
    title = Column(String(200), nullable=False)
    description = Column(Text)
    ot_type = Column(String(50)) 
    priority = Column(String(50)) 
    status = Column(String(50), default="1. Por Asignar") 
    
    created_at = Column(DateTime, default=datetime.utcnow)
    closed_at = Column(DateTime, nullable=True)
    
    clinic = relationship("Clinic")
    equipment = relationship("Equipment")

    # 7. CATÁLOGO DE RECURSOS (Inventario y Personal)
class SparePart(Base):
    __tablename__ = 'spare_parts'
    id = Column(Integer, primary_key=True)
    code = Column(String(50), unique=True)
    name = Column(String(150), nullable=False)
    stock = Column(Float, default=0.0)
    unit_cost = Column(Float, default=0.0)

class Labor(Base):
    __tablename__ = 'labor'
    id = Column(Integer, primary_key=True)
    name = Column(String(150), nullable=False)
    specialty = Column(String(100))
    hourly_rate = Column(Float, default=0.0)

# 8. IMPUTACIÓN A OTs (Vales de Almacén y Bitácora)
class WorkOrderPart(Base):
    __tablename__ = 'work_order_parts'
    id = Column(Integer, primary_key=True)
    work_order_id = Column(Integer, ForeignKey('work_orders.id'))
    spare_part_id = Column(Integer, ForeignKey('spare_parts.id'))
    quantity = Column(Float, nullable=False)
    cost_at_time = Column(Float, nullable=False) # Congela el costo al momento del uso
    
    work_order = relationship("WorkOrder", backref="used_parts")
    spare_part = relationship("SparePart")

class WorkOrderLabor(Base):
    __tablename__ = 'work_order_labor'
    id = Column(Integer, primary_key=True)
    work_order_id = Column(Integer, ForeignKey('work_orders.id'))
    labor_id = Column(Integer, ForeignKey('labor.id'))
    hours_worked = Column(Float, nullable=False)
    rate_at_time = Column(Float, nullable=False) # Congela la tarifa por hora
    
    work_order = relationship("WorkOrder", backref="logged_labor")
    labor = relationship("Labor")

    # 9. PRESUPUESTOS Y COBROS (Triángulo Financiero)
class Budget(Base):
    __tablename__ = 'budgets'
    id = Column(Integer, primary_key=True)
    work_order_id = Column(Integer, ForeignKey('work_orders.id'), unique=True)
    amount_quoted = Column(Float, nullable=False, default=0.0) # Precio cobrado al cliente
    status = Column(String(50), default="1. Cotizado") # Cotizado, Aprobado, Facturado, Cobrado
    
    work_order = relationship("WorkOrder", backref="budget")

    # 9. PRESUPUESTOS Y COBROS (Modelo Avanzado de Partidas)
class Proposal(Base):
    __tablename__ = 'proposals'
    id = Column(Integer, primary_key=True)
    clinic_id = Column(Integer, ForeignKey('clinics.id'))
    offer_number = Column(String(50))
    attention_to = Column(String(100))
    intro_text = Column(String(255))
    discount_pct = Column(Float, default=0.0)
    tax_pct = Column(Float, default=16.0)
    status = Column(String(50), default="1. Cotizado")
    created_at = Column(DateTime, default=datetime.utcnow)
    amount_paid = Column(Float, default=0.0) # NUEVO: Dinero real cobrado/transferido
    amount_paid = Column(Float, default=0.0) 
    conditions = Column(String(2000)) # NUEVO: Campo para guardar condiciones dinámicas

    clinic = relationship("Clinic")
    items = relationship("ProposalItem", backref="proposal", cascade="all, delete-orphan")

class ProposalItem(Base):
    __tablename__ = 'proposal_items'
    id = Column(Integer, primary_key=True)
    proposal_id = Column(Integer, ForeignKey('proposals.id'))
    ot_id = Column(Integer, ForeignKey('work_orders.id'), nullable=True) # Para vincular la OT
    code = Column(String(50))
    quantity = Column(Float, default=1.0)
    description = Column(String(500))
    unit_price = Column(Float, default=0.0)

    ot = relationship("WorkOrder")

   # 10. GESTIÓN DE USUARIOS (SISTEMA DE LOGIN)
class User(Base):
    __tablename__ = 'users'
    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, nullable=False)
    password = Column(String(100), nullable=False)
    role = Column(String(50), default="Técnico") # "Admin" o "Técnico"
    email = Column(String(150))
    is_active = Column(Boolean, default=True)