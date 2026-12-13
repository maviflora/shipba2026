// Linaje: no importa qué dice el archivo sino de dónde vino. Son datos: IT puede cambiarlos.
import type { Level } from './tipos'

export type Origin = { kind: string; match: string; level: Level }

// Se buscan (en minúscula) en la URL de descarga del archivo y en su ruta.
export const ORIGINS: Origin[] = [
  { kind: 'archivo bajado de Salesforce', match: 'salesforce.com', level: 'block' },
  { kind: 'archivo bajado de Salesforce', match: 'force.com', level: 'block' },
  { kind: 'archivo bajado de HubSpot', match: 'hubspot.com', level: 'block' },
  { kind: 'archivo bajado de Workday', match: 'workday.com', level: 'block' },
  { kind: 'archivo bajado del sistema de sueldos', match: 'bejerman', level: 'block' },
  { kind: 'archivo bajado de Google Drive', match: 'drive.google.com', level: 'warn' },
  { kind: 'archivo bajado de Google Drive', match: 'docs.google.com', level: 'warn' },
  { kind: 'archivo bajado de SharePoint', match: 'sharepoint.com', level: 'warn' },
  { kind: 'archivo de una carpeta de Finanzas', match: '/finanzas/', level: 'block' },
  { kind: 'archivo de una carpeta de RR.HH.', match: '/rrhh/', level: 'block' },
  { kind: 'archivo de una carpeta de Legal', match: '/legal/', level: 'block' },
]

// Etiquetas de sensibilidad de Microsoft (Purview / MSIP) que frenan el archivo.
export const BLOCKED_LABELS = ['confidential', 'confidencial', 'highly confidential', 'restricted', 'restringido', 'secret']
