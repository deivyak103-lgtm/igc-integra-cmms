// src/services/emailService.js
import { toast } from 'sonner';

const STORAGE_ZOHO_CONFIG = 'igc_zoho_emailjs_config';

export const getZohoEmailConfig = () => {
  const saved = localStorage.getItem(STORAGE_ZOHO_CONFIG);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
  }
  return {
    correoRemitenteZoho: 'presidencia@igcintegra.com',
    serviceId: '',
    templateId: '',
    publicKey: ''
  };
};

export const saveZohoEmailConfig = (configObj) => {
  localStorage.setItem(STORAGE_ZOHO_CONFIG, JSON.stringify(configObj));
};

// Envío de Propuesta Comercial o Acta de OT vía Zoho Mail (EmailJS API + Fallback Mailto)
export const enviarCorreoCorporativoZoho = async ({
  destinatarioEmail,
  asunto,
  cuerpoMensaje,
  clienteNombre,
  documentoReferencia
}) => {
  const config = getZohoEmailConfig();
  const emailLimpio = (destinatarioEmail || '').split('/')[0].trim();

  if (!emailLimpio) {
    toast.error('El registro actual no tiene un correo electrónico de destinatario válido.');
    return false;
  }

  // Si el usuario configuró sus credenciales de EmailJS vinculadas a Zoho Mail, dispara por API REST
  if (config.serviceId && config.templateId && config.publicKey) {
    try {
      const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: config.serviceId,
          template_id: config.templateId,
          user_id: config.publicKey,
          template_params: {
            to_email: emailLimpio,
            to_name: clienteNombre || 'Estimado Cliente',
            from_name: 'IGC INTEGRA, C.A. (RIF: J-507899632)',
            reply_to: config.correoRemitenteZoho || 'presidencia@igcintegra.com',
            subject: asunto,
            message: cuerpoMensaje,
            reference: documentoReferencia || ''
          }
        })
      });

      if (response.ok) {
        toast.success(
          `Correo corporativo enviado exitosamente a ${emailLimpio} a través de Zoho Mail.`
        );
        return true;
      }

      toast.warning(
        'EmailJS no pudo completar el envío directo. Abriendo tu cliente de correo predeterminado...'
      );
    } catch (error) {
      console.warn('Error en API EmailJS, abriendo cliente de correo directo:', error);
      toast.warning(
        'No fue posible conectar con EmailJS. Abriendo tu cliente de correo predeterminado...'
      );
    }
  }

  // Disparo directo enriquecido al cliente de correo Zoho Mail / predeterminado sin abrir pestaña en blanco
  const mailtoUrl = `mailto:${encodeURIComponent(emailLimpio)}?subject=${encodeURIComponent(asunto || '')}&body=${encodeURIComponent(cuerpoMensaje || '')}`;
  window.location.href = mailtoUrl;
  return true;
};
