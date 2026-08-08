import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronDown, ChevronUp, Search, Plus, Trash2, LayoutGrid, Grid3x3,
  ArrowRight, ArrowLeft, AlertTriangle, AlertCircle, ShieldCheck, Check, X, Loader2,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Escalas (igual a las hojas "Escala Probabilidad" / "Escala Impacto" del Excel)
// ---------------------------------------------------------------------------
const NIVELES_PROBABILIDAD = [
  { peso: 1, nombre: 'Muy baja', detalle: 'Muy poco frecuente · Décadas' },
  { peso: 2, nombre: 'Baja', detalle: 'Poco frecuente · Cada varios años' },
  { peso: 3, nombre: 'Media', detalle: 'Normal · Una vez al año' },
  { peso: 4, nombre: 'Alta', detalle: 'Frecuente · Mensualmente' },
  { peso: 5, nombre: 'Muy alta', detalle: 'Muy frecuente · A diario' },
];

const NIVELES_IMPACTO = [
  { peso: 1, nombre: 'Muy bajo', detalle: 'Puede ser ignorado de manera segura' },
  { peso: 2, nombre: 'Bajo', detalle: 'Menor, manejable con procesos rutinarios' },
  { peso: 3, nombre: 'Medio', detalle: 'Considerable, manejable con procesos estándar' },
  { peso: 4, nombre: 'Alto', detalle: 'Crítico, mayores costos y retrasos' },
  { peso: 5, nombre: 'Muy alto', detalle: 'Extremo, impacto financiero/reputacional catastrófico' },
];

const nombreProbabilidad = peso => NIVELES_PROBABILIDAD.find(n => n.peso === peso)?.nombre ?? '—';
const nombreImpacto = peso => NIVELES_IMPACTO.find(n => n.peso === peso)?.nombre ?? '—';

// ---------------------------------------------------------------------------
// Lógica de cálculo (idéntica a la del Excel)
// ---------------------------------------------------------------------------
function categoria(score) {
  if (score <= 4) return 'Baja';
  if (score <= 12) return 'Media';
  return 'Alta';
}

function riesgoInherente(prob, imp) {
  return prob * imp;
}

// El Excel nunca deja pesos negativos: se topa en cero antes de multiplicar
function riesgoResidual(prob, imp, redProb, redImp) {
  return Math.max(0, prob - redProb) * Math.max(0, imp - redImp);
}

function generarCodigo(riesgosActuales) {
  const nums = riesgosActuales
    .map(r => /^RI(\d+)$/.exec(r.codigo))
    .filter(Boolean)
    .map(m => parseInt(m[1], 10));
  const siguiente = (nums.length ? Math.max(...nums) : 0) + 1;
  return 'RI' + String(siguiente).padStart(3, '0');
}

function colorCelda(score) {
  if (score <= 4) return 'bg-emerald-50 text-emerald-700 border-emerald-100';
  if (score <= 12) return 'bg-amber-50 text-amber-700 border-amber-100';
  if (score <= 16) return 'bg-rose-50 text-rose-700 border-rose-100';
  if (score <= 20) return 'bg-rose-100 text-rose-800 border-rose-200';
  return 'bg-rose-200 text-rose-900 border-rose-300';
}

const BORRADOR_INICIAL = {
  nombre: '', descripcion: '', probabilidad: 3, impacto: 3,
  control: '', reduccionProb: 0, reduccionImpacto: 0,
};

// ---------------------------------------------------------------------------
// Los 28 riesgos reales del Excel (Identificación + Análisis + Controles)
// ---------------------------------------------------------------------------
const RIESGOS_INICIALES = [
  { codigo: 'RI001', nombre: 'Servidores sin cifrado', descripcion: 'Los servidores de producción no estan cifrados, lo cual presenta un riesgo de ataques de hombre en el medio y compromete la confidencialidad d ela información.', probabilidad: 2, impacto: 4, control: 'Implementar cifrado en tránsito', reduccionProb: 0, reduccionImpacto: 3 },
  { codigo: '504310082', nombre: 'Suplantación de Identidad', descripcion: 'Una persona logra ingresar a algún sistema mediante información robada para acceder a las cuentas bancarias, tarjetas de crédito, redes sociales de la persona perjudicada', probabilidad: 2, impacto: 4, control: 'Utilizar contraseñas fuertes y seguras. Evitar usar información personal.', reduccionProb: 3, reduccionImpacto: 2 },
  { codigo: '504450096', nombre: 'Falta de disponibilidad dentro de la nube', descripcion: 'Esto ocurre cuando el ISP en la nube experimenta interrupciones o fallos entonces los usuarios de la organizacion podrían perder acceso a sus datos y aplicaciones.', probabilidad: 5, impacto: 3, control: 'Implementacion de monitoreos constantes para verificar el rendimiento ,de igual forma se puede implementar un sistema de balanceo de cargas para distribuir el trafico de datos en multiples servidores', reduccionProb: 5, reduccionImpacto: 4 },
  { codigo: '504460444', nombre: 'Daño de un equipo de computo.', descripcion: 'Posibilidad de daño a dispositivos informáticos debido a factores como fluctuaciones eléctricas, sobrecalentamiento, malware o accidentes físicos. Esto podría resultar en pérdida de datos, interrupciones y costosas reparaciones.', probabilidad: 4, impacto: 3, control: 'Implementar medidas preventivas como el uso de sistemas de respaldo de energía, instalar software de seguridad actualizado y promover buenas prácticas de uso y cuidado de los equipos.', reduccionProb: 0, reduccionImpacto: 2 },
  { codigo: '504390321', nombre: 'Contraseñas Débiles', descripcion: 'Las contraseñas débiles o predecibles, son aquellas que no tienen complejidad y no ofrecen suficiente resistencia contra ataques, esto puede resultar en que terceros las adivinen con facilidad y puedan acceder a la información contenida en sistemas, aplicaciones o cuentas.', probabilidad: 4, impacto: 4, control: 'Políticas de contraseñas fuertes. Monitoreo y cumplimiento. Eduación y concienciación. Bloqueo de cuentas. Evaluación de fuerza de contraseñas. Sesiones de cierre automático.', reduccionProb: 2, reduccionImpacto: 2 },
  { codigo: '504470720', nombre: 'Estafa bancaria por email (Phishing)', descripcion: 'Los estafadores envían un correo electrónico falso o un enlace solicitando información bancaria para acceder a los datos del cliente, haciéndose pasar por una entidad financiera legítima.', probabilidad: 5, impacto: 5, control: 'Filtros de correo electrónico / Concientización a la población sobre el phishing', reduccionProb: 3, reduccionImpacto: 4 },
  { codigo: '604630276', nombre: 'Ataques de denegación de servicio (DDoS)', descripcion: 'Estos ataques buscan abrumar los sistemas y servicios de una empresa, lo que resulta en interrupciones en línea y pérdida de ingresos.', probabilidad: 4, impacto: 3, control: 'Servicios de Protección DDoS Gestionados', reduccionProb: 3, reduccionImpacto: 2 },
  { codigo: '504310647', nombre: 'Robo de credenciales', descripcion: 'Se trata de una de las técnicas más modernas del hacking para extraer las credenciales de autenticación de uno o varios usuarios para ingresar en sus computadoras.', probabilidad: 5, impacto: 4, control: 'Refuerzar la vigilancia de las sesiones en tiempo real e implementar un sistema de alertas y políticas de seguridad para usuarios.', reduccionProb: 3, reduccionImpacto: 3 },
  { codigo: '504250655', nombre: 'Ataques externos', descripcion: 'El objetivo de los ciberdelincuentes es robar distintos tipos de información(bancarias, comerciales o personales). Dos tipos de de amenazas que mayor afecta hoy en día son DDoS (inutilizan los sistemas informáticos de la empresa) o ataques con malware de tipo ransomware (encriptan los datos de la empresa).', probabilidad: 5, impacto: 5, control: 'Iniciar el equipo en Modo seguro puede solucionar los ataques de ransomware y una herramienta que nos puede ser útil para mitigar los ataques de Ddos o puede ser Firewall de aplicaciones web', reduccionProb: 4, reduccionImpacto: 4 },
  { codigo: '504290563', nombre: 'Fugas de información', descripcion: 'Sin descripción registrada en el Excel original.', probabilidad: 1, impacto: 1, control: 'Sin control definido en el Excel original.', reduccionProb: 0, reduccionImpacto: 0 },
  { codigo: '504410318', nombre: 'Keyloggers', descripcion: 'Se trata de un malware malicioso que registra las pulsaciones que se realizan en el teclado, capturas de pantalla, entre otros. Hacen un seguimiento sin el permiso del usuario y aveces lo utilizan con fines delictivos, lo cual capturan inmoracion importante como datos financieros entre otros.', probabilidad: 3, impacto: 3, control: 'Usar el navegador en modo incognito', reduccionProb: 3, reduccionImpacto: 3 },
  { codigo: '504280564', nombre: 'Robo de equipos de cómputo', descripcion: 'Es la posibilidad de robo de que equipos como computadoras portátiles, tabletas o teléfonos móviles propiedad de una empresa sean sustraídos ilegalmente. Esto a su vez puede resultar en la exposición y posible acceso no autorizado a datos sensibles.', probabilidad: 3, impacto: 4, control: 'Limitar el acceso a áreas donde se encuentran los dispositivos de cómputo y establecer medidas de seguridad como tarjetas de acceso o sistemas de seguridad.', reduccionProb: 4, reduccionImpacto: 4 },
  { codigo: '305420521', nombre: 'Alteración de la información de una empresa', descripcion: 'Manipulación no autorizada de la información de la empresa, de fuentes externas o internas.', probabilidad: 4, impacto: 4, control: 'Implementación de controles de acceso y encirptación', reduccionProb: 3, reduccionImpacto: 4 },
  { codigo: '118250098', nombre: 'Pérdida de datos por fallos en la copia de seguridad.', descripcion: 'Consiste en la posibilidad de que los datos críticos de la organización se pierdan debido a un fallo en los procesos de copia de seguridad y recuperación.', probabilidad: 3, impacto: 3, control: 'Verificación y pruebas regulares de copias de seguridad', reduccionProb: 2, reduccionImpacto: 2 },
  { codigo: '504420813', nombre: 'Ataques de inyeccion mediante scrips o a bases de datos mediante SQL', descripcion: 'Estos se tratan de codigos para poder explotar vunerabilidades de diferentes formas ya sea por navegadores weeb o por bases de datos. esto con el objetivo de Redireccionar a sitios maliciosos, caputrar datos personales y financieron de quien visita la pagina infectada. En el caso de las bases de datos para obtener acceso a los datos dentro de esta y realizar diversas tareas.', probabilidad: 4, impacto: 5, control: 'Mejora en seguridad de bases de datos y servidores webs', reduccionProb: 3, reduccionImpacto: 1 },
  { codigo: '504390363', nombre: 'Puerta Trasera', descripcion: 'Este es un método secreto de acceso no autorizado a un sistema o red, el cual permite evadir los mecanismos de autentificación y seguridad. Estas pueden ser usadas por los atacantes para acceder y controlar los sistemas, robar información o bien realizar acciones maliciosas sin ser detectados.', probabilidad: 4, impacto: 5, control: 'Realizar revisaciones regulares de seguridad en sistemas para identificar posibles vulnerabilidades y revisar detalladamente el código para identificar si existen puertas traseras.', reduccionProb: 3, reduccionImpacto: 3 },
  { codigo: '504400644', nombre: 'Ataque de denegación de servicios (DoS)', descripcion: 'El ataque DoS es un intento por interrumpir la disponibilidad y accesibilidad de un servicio o aplicación en linea provocando que se vuelva inaccesible para los usuarios. El objetivo es poder saturar el sistema con una cantidad abrumadora de trafico.', probabilidad: 5, impacto: 4, control: 'Configurar la infraestructura de red para limitar el impacto del ataque DoS, también se puede implementar un sistema de monitoreo para detectar patrones inusuales en tiempo real', reduccionProb: 4, reduccionImpacto: 4 },
  { codigo: '504270353', nombre: 'Phishing', descripcion: 'Es un intento fraudulento de obtener información confidencial a través de comunicaciones electrónicas que parecen legítimas. Por ejemplo, correos falsos que imitan a bancos u otros servicios.', probabilidad: 1, impacto: 5, control: 'Sin control definido en el Excel original.', reduccionProb: 0, reduccionImpacto: 0 },
  { codigo: '504370580', nombre: 'Fuga de datos', descripcion: 'Evento en el cual información confidencial o sensible se divulga, se accede o se roba sin autorización', probabilidad: 1, impacto: 1, control: 'Sin control definido en el Excel original.', reduccionProb: 0, reduccionImpacto: 0 },
  { codigo: '504400556', nombre: 'Spoofing', descripcion: 'Una persona (Atacante) crea un sitio web falso exactamente igual que tenga las funcionalidades similares al sitio original de una empresa con la idea de robar la informacion de los usuarios', probabilidad: 4, impacto: 5, control: 'implementar autenticion (2FA) y alertar a los usuarios de estos sitios', reduccionProb: 3, reduccionImpacto: 4 },
  { codigo: '504410270', nombre: 'Malvertising', descripcion: 'Muchas personas se ven expuestas cuando de anuncios en línea hablamos. Sin embargo, muchos de estos anuncios pueden parecer inofensivo pero pueden ocultar amenazas. Como, por ejemplo: redirigirte a sitios peligros donde se expongan tus datos o se dañe tu dispositivo.', probabilidad: 4, impacto: 3, control: 'Utilizar bloqueo de anuncios en los navegadores y ser prudente al hacer clic en anuncios', reduccionProb: 3, reduccionImpacto: 1 },
  { codigo: '504330155', nombre: 'Ransomware', descripcion: 'Tipo de ataque en el que se niega el acceso a un usuario u organización a la información almacenada en sus dispositivos mediante el uso de cifrado, con el fin de exigir a la víctima a pagar una cantidad para el descifrado de la misma.', probabilidad: 5, impacto: 5, control: 'Mantener respaldos de datos eficientemente y que estos estén apropiadamente almacenados, ya sea de manera offline o out of band', reduccionProb: 0, reduccionImpacto: 4 },
  { codigo: '504380590', nombre: 'SQL Injection', descripcion: 'Un atacante intenta acceder a la información o registros de todos los usuarios, o de usuarios con privilegios de administrador con el objetivo de acceder a información confidencial', probabilidad: 4, impacto: 5, control: 'Restringir caracteres especiales en los inputs, limpiar cadenas de conexión, usar consultas preparadas', reduccionProb: 3, reduccionImpacto: 4 },
  { codigo: '504420108', nombre: 'Fuga de Datos Confidenciales', descripcion: 'Un empleado fue despedido, por lo que publicó la información sensible de la empresa como acto de venganza', probabilidad: 2, impacto: 4, control: 'Investigar cómo el empleado pudo acceder a los sistemas y qué medidas de seguridad fallaron', reduccionProb: 0, reduccionImpacto: 3 },
  { codigo: 'CYB-NET-001', nombre: 'Saturación del perímetro por ataque DDoS', descripcion: 'Una botnet genera tráfico masivo contra el gateway, el balanceador o el firewall de aplicaciones, dejando indisponibles el portal y las API públicas.', probabilidad: 4, impacto: 5, control: 'Protección DDoS administrada, limitación de solicitudes, autoscaling, monitoreo del tráfico y procedimiento de respuesta ante saturación.', reduccionProb: 1, reduccionImpacto: 2 },
  { codigo: 'CYB-APP-001', nombre: 'Inyección SQL en una API expuesta', descripcion: 'Una entrada no validada permite alterar una consulta y consultar o modificar información sensible almacenada por la aplicación.', probabilidad: 3, impacto: 5, control: 'Consultas parametrizadas, validación de entradas, revisión de código, SAST/DAST y reglas específicas en el WAF.', reduccionProb: 2, reduccionImpacto: 1 },
  { codigo: 'CYB-DAT-001', nombre: 'Exposición de copias de seguridad sin cifrado', descripcion: 'Un repositorio de respaldos queda accesible desde una red no confiable o con permisos excesivos, exponiendo datos personales y operativos.', probabilidad: 4, impacto: 5, control: 'Cifrado de respaldos, administración centralizada de llaves, endpoints privados, mínimo privilegio, revisión de accesos y copias inmutables.', reduccionProb: 2, reduccionImpacto: 2 },
  { codigo: 'CYB-IAM-001', nombre: 'Compromiso de una cuenta privilegiada sin MFA', descripcion: 'El robo de una contraseña administrativa permite modificar configuraciones, crear accesos persistentes y extraer información de varios sistemas.', probabilidad: 5, impacto: 5, control: 'MFA resistente al phishing, acceso privilegiado justo a tiempo, PAM, acceso condicional, rotación de credenciales y alertas de comportamiento anómalo.', reduccionProb: 3, reduccionImpacto: 2 },
];

// ---------------------------------------------------------------------------
// Piezas pequeñas de UI
// ---------------------------------------------------------------------------
function Chip({ label, score, cat }) {
  const estilos = {
    Baja: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Media: 'bg-amber-50 text-amber-700 border-amber-200',
    Alta: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  const punto = {
    Baja: 'bg-emerald-500',
    Media: 'bg-amber-500',
    Alta: 'bg-rose-500',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold whitespace-nowrap ${estilos[cat]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${punto[cat]}`} />
      <span className="text-xs font-bold uppercase tracking-wide opacity-70">{label}</span>
      <span>{score}</span>
      <span className="opacity-60">· {cat}</span>
    </span>
  );
}

function StatBox({ label, value, sub }) {
  return (
    <div className="bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
      <div className="text-xs uppercase tracking-wide text-slate-400 font-semibold mb-1">{label}</div>
      <div className="text-sm text-slate-800">
        <span className="text-base font-bold text-slate-900">{value}</span>
        {sub && <span className="text-slate-400"> {sub}</span>}
      </div>
    </div>
  );
}

function ResumenCard({ icon: Icon, label, value, colorClasses }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${colorClasses}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-2xl font-bold text-slate-900 leading-none">{value}</div>
        <div className="text-xs text-slate-500 mt-1 truncate">{label}</div>
      </div>
    </div>
  );
}

function RiskCard({ riesgo, expandido, onToggle, onEliminar, confirmDelete, onConfirmDelete, onCancelDelete }) {
  const inherente = riesgoInherente(riesgo.probabilidad, riesgo.impacto);
  const catInherente = categoria(inherente);
  const residual = riesgoResidual(riesgo.probabilidad, riesgo.impacto, riesgo.reduccionProb, riesgo.reduccionImpacto);
  const catResidual = categoria(residual);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden transition-shadow hover:shadow-sm">
      <button onClick={onToggle} className="w-full flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 text-left">
        <div className="flex items-center gap-2 min-w-0 flex-1 basis-full sm:basis-0">
          <span className="text-xs font-mono text-slate-400 shrink-0">{riesgo.codigo}</span>
          <span className="font-medium text-slate-900 truncate">{riesgo.nombre}</span>
        </div>
        <div className="flex items-center gap-2 ml-auto shrink-0">
          <Chip label="Inh" score={inherente} cat={catInherente} />
          <Chip label="Res" score={residual} cat={catResidual} />
          {expandido ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </div>
      </button>

      {expandido && (
        <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">{riesgo.descripcion}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatBox label="Probabilidad" value={riesgo.probabilidad} sub={`/5 · ${nombreProbabilidad(riesgo.probabilidad)}`} />
            <StatBox label="Impacto" value={riesgo.impacto} sub={`/5 · ${nombreImpacto(riesgo.impacto)}`} />
            <StatBox label="Reduce prob." value={`-${riesgo.reduccionProb}`} />
            <StatBox label="Reduce impacto" value={`-${riesgo.reduccionImpacto}`} />
          </div>

          <div>
            <div className="text-xs uppercase tracking-wide text-slate-400 font-semibold mb-1">Control</div>
            <p className="text-sm text-slate-700">{riesgo.control}</p>
          </div>

          <div className="flex justify-end pt-1">
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">¿Eliminar este riesgo?</span>
                <button onClick={onCancelDelete} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Cancelar</button>
                <button onClick={onEliminar} className="text-xs px-3 py-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700">Eliminar</button>
              </div>
            ) : (
              <button onClick={onConfirmDelete} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                <Trash2 className="w-3.5 h-3.5" /> Eliminar riesgo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Wizard para agregar un riesgo nuevo
// ---------------------------------------------------------------------------
function OpcionEscala({ peso, nombre, detalle, seleccionado, onSelect }) {
  const activo = seleccionado === peso;
  return (
    <button
      type="button"
      onClick={() => onSelect(peso)}
      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
        activo ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:bg-slate-50'
      }`}
    >
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
        activo ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
      }`}>{peso}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900">{nombre}</span>
        <span className="block text-xs text-slate-500 truncate">{detalle}</span>
      </span>
      {activo && <Check className="w-4 h-4 text-indigo-600 ml-auto shrink-0" />}
    </button>
  );
}

function SelectorNumero({ valor, max, onChange }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: max + 1 }, (_, i) => i).map(n => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`w-9 h-9 rounded-lg text-sm font-semibold border transition-colors ${
            valor === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >{n}</button>
      ))}
    </div>
  );
}

function Paso1({ borrador, setBorrador }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-1.5">Nombre del riesgo</label>
        <input
          type="text"
          value={borrador.nombre}
          onChange={e => setBorrador({ ...borrador, nombre: e.target.value })}
          placeholder="Ej. Acceso no autorizado a base de datos"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-1.5">Descripción</label>
        <textarea
          value={borrador.descripcion}
          onChange={e => setBorrador({ ...borrador, descripcion: e.target.value })}
          placeholder="Describí en qué consiste el riesgo y qué lo podría causar..."
          rows={4}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        />
      </div>
    </div>
  );
}

function Paso2({ borrador, setBorrador }) {
  const inherente = riesgoInherente(borrador.probabilidad, borrador.impacto);
  const catInherente = categoria(inherente);
  return (
    <div className="space-y-5">
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">Probabilidad</label>
        <div className="space-y-1.5">
          {NIVELES_PROBABILIDAD.map(n => (
            <OpcionEscala key={n.peso} peso={n.peso} nombre={n.nombre} detalle={n.detalle}
              seleccionado={borrador.probabilidad} onSelect={p => setBorrador({ ...borrador, probabilidad: p })} />
          ))}
        </div>
      </div>
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">Impacto</label>
        <div className="space-y-1.5">
          {NIVELES_IMPACTO.map(n => (
            <OpcionEscala key={n.peso} peso={n.peso} nombre={n.nombre} detalle={n.detalle}
              seleccionado={borrador.impacto} onSelect={p => setBorrador({ ...borrador, impacto: p })} />
          ))}
        </div>
      </div>
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
        <span className="text-sm text-slate-600">Riesgo inherente</span>
        <Chip label="Inh" score={inherente} cat={catInherente} />
      </div>
    </div>
  );
}

function Paso3({ borrador, setBorrador }) {
  const residual = riesgoResidual(borrador.probabilidad, borrador.impacto, borrador.reduccionProb, borrador.reduccionImpacto);
  const catResidual = categoria(residual);
  return (
    <div className="space-y-5">
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-1.5">Control / mitigación</label>
        <textarea
          value={borrador.control}
          onChange={e => setBorrador({ ...borrador, control: e.target.value })}
          placeholder="Describí el control que reduce este riesgo..."
          rows={3}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">
          Reducción de probabilidad <span className="text-slate-400 font-normal">(0 a 5)</span>
        </label>
        <SelectorNumero valor={borrador.reduccionProb} max={5} onChange={n => setBorrador({ ...borrador, reduccionProb: n })} />
      </div>
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">
          Reducción de impacto <span className="text-slate-400 font-normal">(0 a 5)</span>
        </label>
        <SelectorNumero valor={borrador.reduccionImpacto} max={5} onChange={n => setBorrador({ ...borrador, reduccionImpacto: n })} />
      </div>
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
        <span className="text-sm text-slate-600">Riesgo residual</span>
        <Chip label="Res" score={residual} cat={catResidual} />
      </div>
    </div>
  );
}

function AgregarView({ paso, setPaso, borrador, setBorrador, onGuardar }) {
  const etiquetas = ['Descripción', 'Probabilidad e impacto', 'Control y guardar'];
  const puedeAvanzar = paso === 1 ? borrador.nombre.trim().length > 0 : true;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 max-w-xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        {etiquetas.map((label, i) => {
          const n = i + 1;
          return (
            <React.Fragment key={label}>
              <div className="flex items-center gap-2">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  n === paso ? 'bg-indigo-600 text-white' : n < paso ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'
                }`}>
                  {n < paso ? <Check className="w-3.5 h-3.5" /> : n}
                </span>
                <span className={`text-xs font-medium hidden sm:inline ${n === paso ? 'text-slate-900' : 'text-slate-400'}`}>{label}</span>
              </div>
              {n < 3 && <div className={`flex-1 h-px ${n < paso ? 'bg-indigo-200' : 'bg-slate-100'}`} />}
            </React.Fragment>
          );
        })}
      </div>

      {paso === 1 && <Paso1 borrador={borrador} setBorrador={setBorrador} />}
      {paso === 2 && <Paso2 borrador={borrador} setBorrador={setBorrador} />}
      {paso === 3 && <Paso3 borrador={borrador} setBorrador={setBorrador} />}

      <div className="flex items-center justify-between mt-6 pt-5 border-t border-slate-100">
        {paso > 1 ? (
          <button onClick={() => setPaso(paso - 1)} className="flex items-center gap-1.5 text-sm font-medium text-slate-600 px-4 py-2.5 rounded-xl hover:bg-slate-50">
            <ArrowLeft className="w-4 h-4" /> Atrás
          </button>
        ) : <span />}

        {paso < 3 ? (
          <button
            disabled={!puedeAvanzar}
            onClick={() => setPaso(paso + 1)}
            className="flex items-center gap-1.5 text-sm font-semibold text-white bg-indigo-600 px-4 py-2.5 rounded-xl hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Siguiente <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button onClick={onGuardar} className="flex items-center gap-1.5 text-sm font-semibold text-white bg-indigo-600 px-4 py-2.5 rounded-xl hover:bg-indigo-700">
            <Check className="w-4 h-4" /> Guardar riesgo
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mapa de calor
// ---------------------------------------------------------------------------
function MapaCalor({ riesgos, celdaSeleccionada, setCeldaSeleccionada }) {
  const conteo = {};
  riesgos.forEach(r => {
    const key = `${r.probabilidad}-${r.impacto}`;
    conteo[key] = conteo[key] || [];
    conteo[key].push(r);
  });

  const filas = [5, 4, 3, 2, 1];
  const columnas = [1, 2, 3, 4, 5];
  const seleccionActual = celdaSeleccionada ? (conteo[`${celdaSeleccionada.prob}-${celdaSeleccionada.imp}`] || []) : [];

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 overflow-x-auto">
        <div className="min-w-max">
          <div className="text-center text-xs font-semibold text-slate-500 uppercase tracking-wide pb-2 pl-28">Impacto</div>
          <div className="flex gap-1.5">
            <div className="w-28 shrink-0 flex items-center justify-center">
              <span
                className="text-xs font-semibold text-slate-500 uppercase tracking-wide"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >Probabilidad</span>
            </div>
            <div className="flex-1">
              <div className="grid grid-cols-5 gap-1.5 mb-1.5">
                {columnas.map(c => (
                  <div key={c} className="text-center text-xs font-medium text-slate-400">{nombreImpacto(c)} ({c})</div>
                ))}
              </div>
              {filas.map(p => (
                <div key={p} className="grid grid-cols-5 gap-1.5 mb-1.5">
                  {columnas.map(c => {
                    const score = p * c;
                    const items = conteo[`${p}-${c}`] || [];
                    const activa = celdaSeleccionada && celdaSeleccionada.prob === p && celdaSeleccionada.imp === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCeldaSeleccionada(activa ? null : { prob: p, imp: c })}
                        className={`aspect-square rounded-xl border flex flex-col items-center justify-center transition-transform hover:scale-105 ${colorCelda(score)} ${activa ? 'ring-2 ring-indigo-500 ring-offset-1' : ''}`}
                      >
                        <span className="text-sm sm:text-base font-bold leading-none">{score}</span>
                        {items.length > 0 && (
                          <span className="text-xs mt-1 opacity-80">{items.length} riesgo{items.length > 1 ? 's' : ''}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="flex justify-between text-xs text-slate-400 px-1 mt-1">
                <span>{nombreProbabilidad(1)} (1)</span>
                <span>{nombreProbabilidad(5)} (5) ↑</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {celdaSeleccionada && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-slate-800">
              Probabilidad {nombreProbabilidad(celdaSeleccionada.prob)} ({celdaSeleccionada.prob}) × Impacto {nombreImpacto(celdaSeleccionada.imp)} ({celdaSeleccionada.imp})
            </span>
            <button onClick={() => setCeldaSeleccionada(null)} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          {seleccionActual.length === 0 ? (
            <p className="text-sm text-slate-400">No hay riesgos registrados en esta celda.</p>
          ) : (
            <ul className="space-y-1.5">
              {seleccionActual.map(r => (
                <li key={r.codigo} className="text-sm text-slate-600 flex gap-2">
                  <span className="font-mono text-xs text-slate-400 shrink-0">{r.codigo}</span> {r.nombre}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap gap-4">
        {[
          { cat: 'Baja', rango: '0 a 4', color: 'bg-emerald-400' },
          { cat: 'Media', rango: '5 a 12', color: 'bg-amber-400' },
          { cat: 'Alta', rango: '13 a 25', color: 'bg-rose-400' },
        ].map(l => (
          <div key={l.cat} className="flex items-center gap-2 text-xs text-slate-500">
            <span className={`w-2.5 h-2.5 rounded-full ${l.color}`} />
            <span className="font-semibold text-slate-700">{l.cat}</span> ({l.rango})
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
function DashboardView({
  riesgos, todosLosRiesgos, busqueda, setBusqueda, filtro, setFiltro,
  expandido, onToggle, onEliminar, confirmarEliminar, setConfirmarEliminar,
}) {
  const conteos = { Alta: 0, Media: 0, Baja: 0 };
  todosLosRiesgos.forEach(r => {
    conteos[categoria(riesgoInherente(r.probabilidad, r.impacto))]++;
  });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <ResumenCard icon={LayoutGrid} label="Riesgos totales" value={todosLosRiesgos.length} colorClasses="bg-slate-100 text-slate-600" />
        <ResumenCard icon={AlertTriangle} label="Riesgo alto" value={conteos.Alta} colorClasses="bg-rose-50 text-rose-600" />
        <ResumenCard icon={AlertCircle} label="Riesgo medio" value={conteos.Media} colorClasses="bg-amber-50 text-amber-600" />
        <ResumenCard icon={ShieldCheck} label="Riesgo bajo" value={conteos.Baja} colorClasses="bg-emerald-50 text-emerald-600" />
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por código o nombre..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {['Todos', 'Alta', 'Media', 'Baja'].map(cat => (
            <button
              key={cat}
              onClick={() => setFiltro(cat)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border shrink-0 transition-colors ${
                filtro === cat ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >{cat}</button>
          ))}
        </div>
      </div>

      {riesgos.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-sm">No se encontraron riesgos con ese filtro.</div>
      ) : (
        <div className="space-y-2.5">
          {riesgos.map(r => (
            <RiskCard
              key={r.codigo}
              riesgo={r}
              expandido={expandido.has(r.codigo)}
              onToggle={() => onToggle(r.codigo)}
              onEliminar={() => onEliminar(r.codigo)}
              confirmDelete={confirmarEliminar === r.codigo}
              onConfirmDelete={() => setConfirmarEliminar(r.codigo)}
              onCancelDelete={() => setConfirmarEliminar(null)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// App principal
// ---------------------------------------------------------------------------
export default function MatrizRiesgos() {
  const [riesgos, setRiesgos] = useState(RIESGOS_INICIALES);
  const [cargado, setCargado] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [errorStorage, setErrorStorage] = useState(false);

  const [vista, setVista] = useState('dashboard');
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('Todos');
  const [expandido, setExpandido] = useState(new Set());
  const [confirmarEliminar, setConfirmarEliminar] = useState(null);

  const [paso, setPaso] = useState(1);
  const [borrador, setBorrador] = useState(BORRADOR_INICIAL);
  const [celdaSeleccionada, setCeldaSeleccionada] = useState(null);

  // Cargar datos guardados al iniciar (equivalente a localStorage, persiste entre sesiones)
  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const res = await window.storage.get('matriz_riesgos', false);
        if (activo && res && res.value) {
          const parsed = JSON.parse(res.value);
          if (Array.isArray(parsed) && parsed.length > 0) setRiesgos(parsed);
        }
      } catch (e) {
        // No había datos guardados todavía: se usan los 28 riesgos iniciales del Excel
      } finally {
        if (activo) { setCargado(true); setCargando(false); }
      }
    })();
    return () => { activo = false; };
  }, []);

  // Guardar cada cambio
  useEffect(() => {
    if (!cargado) return;
    (async () => {
      try {
        await window.storage.set('matriz_riesgos', JSON.stringify(riesgos), false);
        setErrorStorage(false);
      } catch (e) {
        setErrorStorage(true);
      }
    })();
  }, [riesgos, cargado]);

  const riesgosFiltrados = useMemo(() => {
    return riesgos
      .filter(r => filtro === 'Todos' || categoria(riesgoInherente(r.probabilidad, r.impacto)) === filtro)
      .filter(r => {
        const q = busqueda.trim().toLowerCase();
        if (!q) return true;
        return r.codigo.toLowerCase().includes(q) || r.nombre.toLowerCase().includes(q);
      })
      .sort((a, b) => riesgoInherente(b.probabilidad, b.impacto) - riesgoInherente(a.probabilidad, a.impacto));
  }, [riesgos, filtro, busqueda]);

  function toggleExpandir(codigo) {
    setExpandido(prev => {
      const next = new Set(prev);
      if (next.has(codigo)) next.delete(codigo); else next.add(codigo);
      return next;
    });
  }

  function eliminarRiesgo(codigo) {
    setRiesgos(prev => prev.filter(r => r.codigo !== codigo));
    setConfirmarEliminar(null);
    setExpandido(prev => {
      const next = new Set(prev);
      next.delete(codigo);
      return next;
    });
  }

  function guardarNuevoRiesgo() {
    const codigo = generarCodigo(riesgos);
    setRiesgos(prev => [...prev, { codigo, ...borrador }]);
    setBorrador(BORRADOR_INICIAL);
    setPaso(1);
    setExpandido(prev => new Set(prev).add(codigo));
    setVista('dashboard');
  }

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'agregar', label: 'Agregar riesgo', icon: Plus },
    { id: 'mapa', label: 'Mapa de calor', icon: Grid3x3 },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        <header className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Matriz de Riesgos de Ciberseguridad</h1>
          <p className="text-sm text-slate-500 mt-1">
            Riesgo inherente y residual sobre escala 1–5 · {riesgos.length} riesgos registrados
          </p>
        </header>

        <nav className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit mb-6 overflow-x-auto max-w-full">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setVista(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                vista === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <tab.icon className="w-4 h-4" /> {tab.label}
            </button>
          ))}
        </nav>

        {cargando ? (
          <div className="flex items-center justify-center py-20 text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Cargando matriz de riesgos...
          </div>
        ) : (
          <>
            {vista === 'dashboard' && (
              <DashboardView
                riesgos={riesgosFiltrados}
                todosLosRiesgos={riesgos}
                busqueda={busqueda} setBusqueda={setBusqueda}
                filtro={filtro} setFiltro={setFiltro}
                expandido={expandido} onToggle={toggleExpandir}
                onEliminar={eliminarRiesgo}
                confirmarEliminar={confirmarEliminar} setConfirmarEliminar={setConfirmarEliminar}
              />
            )}
            {vista === 'agregar' && (
              <AgregarView paso={paso} setPaso={setPaso} borrador={borrador} setBorrador={setBorrador} onGuardar={guardarNuevoRiesgo} />
            )}
            {vista === 'mapa' && (
              <MapaCalor riesgos={riesgos} celdaSeleccionada={celdaSeleccionada} setCeldaSeleccionada={setCeldaSeleccionada} />
            )}
          </>
        )}

      </div>
    </div>
  );
}