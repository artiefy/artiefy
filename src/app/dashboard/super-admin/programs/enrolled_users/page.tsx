'use client';

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import Image from 'next/image';

import { useUser } from '@clerk/nextjs';
import { saveAs } from 'file-saver';
import {
  Check,
  ChevronDown,
  ClipboardPaste,
  Columns3,
  Copy,
  Download,
  GraduationCap,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Select, { type SingleValue } from 'react-select';
import * as XLSX from 'xlsx';
import { z } from 'zod';

import { InfoDialog } from '~/app/dashboard/super-admin/components/InfoDialog';
import { CampoFechaLarga } from '~/components/shared/CampoFechaLarga';
import { formatFechaLarga } from '~/lib/formatDate';

import { AdvancedFilterMenu } from './AdvancedFilterMenu';
import ComentariosEstudianteModal from './ComentariosEstudianteModal';

// helpers
const numNullOpt = z.preprocess(
  (v) => (v == null || v === '' ? null : v),
  z.coerce.number().nullable().optional()
);
const strNullOpt = z.preprocess((v) => {
  if (v == null) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null; // Evita stringificar objetos
}, z.string().nullable().optional());

const studentSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    phone: z.string().nullable().optional(),
    address: z.string().nullable().optional(),
    country: z.string().nullable().optional(),
    city: z.string().nullable().optional(),
    birthDate: z.string().nullable().optional(),
    subscriptionStatus: z.string(),
    subscriptionEndDate: z.string().nullable().optional(),
    role: z.string().optional(),
    planType: z.string().nullable().optional(),

    programTitle: z.string().nullish(),
    programTitles: z.array(z.string()).optional(),
    courseTitle: z.string().nullish(),
    courseTitles: z.array(z.string()).optional(),
    nivelNombre: z.string().nullable().optional(),
    purchaseDate: z.string().nullable().optional(),

    // ➕ CAMBIOS: ahora vienen del back desde users.*
    document: strNullOpt,
    modalidad: strNullOpt,
    inscripcionValor: numNullOpt,
    paymentMethod: strNullOpt,
    cuota1Fecha: strNullOpt,
    cuota1Metodo: strNullOpt,
    cuota1Valor: numNullOpt,
    valorPrograma: numNullOpt,

    identificacionTipo: strNullOpt,
    identificacionNumero: strNullOpt,
    nivelEducacion: strNullOpt,
    tieneAcudiente: strNullOpt,
    acudienteNombre: strNullOpt,
    acudienteContacto: strNullOpt,
    acudienteEmail: strNullOpt,

    programa: strNullOpt,
    fechaInicio: strNullOpt,
    comercial: strNullOpt,
    sede: strNullOpt,
    horario: strNullOpt,
    grupos: strNullOpt,
    numeroCuotas: strNullOpt,
    pagoInscripcion: strNullOpt,
    pagoCuota1: strNullOpt,

    idDocKey: strNullOpt,
    utilityBillKey: strNullOpt,
    diplomaKey: strNullOpt,
    pagareKey: strNullOpt,

    // flags del back
    isNew: z.boolean().optional(),
    isSubOnly: z.boolean().optional(),
    enrolledInCourse: z.boolean().optional(),

    inscripcionOrigen: z.preprocess(
      (v) => {
        if (v == null) return undefined;
        if (typeof v !== 'string') return undefined;
        const normalized = v.trim().toLowerCase();
        // Si no coincide con los valores esperados, devolver undefined (será opcional)
        if (normalized !== 'formulario' && normalized !== 'artiefy')
          return undefined;
        return normalized;
      },
      z.enum(['formulario', 'artiefy']).optional()
    ),

    // carteraStatus derivado o desde back (normalizado)
    carteraStatus: z
      .enum(['activo', 'inactivo', 'no verificado'])
      .optional()
      .catch(undefined)
      .transform((v) => {
        if (v == null) return undefined;
        const normalized = v.trim().toLowerCase() as
          'activo' | 'inactivo' | 'no verificado';
        if (!['activo', 'inactivo', 'no verificado'].includes(normalized))
          return undefined;
        return normalized;
      })
      .optional(),
    enrollmentStatus: z.string().optional(),
    userInscriptionDetails: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough(); // 👈 MUY IMPORTANTE

const courseSchema = z.object({
  id: z.string(),
  title: z.string(),
  instructor: z.string().nullable().optional(),
  instructorName: z.string().nullable().optional(),
});
const enrolledUserSchema = z.object({
  id: z.string(),
  programTitle: z.string().nullish(),
});

const apiResponseSchema = z.object({
  students: z.array(studentSchema),
  courses: z.array(courseSchema),
  enrolledUsers: z.array(enrolledUserSchema),
});

const errorResponseSchema = z.object({
  error: z.string(),
});

interface Student {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  address?: string | null;
  country?: string | null;
  city?: string | null;
  birthDate?: string | null;
  subscriptionStatus: string;
  subscriptionEndDate: string | null;
  role?: string;
  planType?: string | null;
  programTitle?: string | null;
  programTitles?: string[];
  courseTitle?: string | null;
  nivelNombre?: string | null;
  purchaseDate?: string | null;

  // 🔽 campos que ahora trae users.*
  document?: string | null;
  modalidad?: string | null;
  inscripcionValor?: number | null;
  paymentMethod?: string | null;
  cuota1Fecha?: string | null;
  cuota1Metodo?: string | null;
  cuota1Valor?: number | null;
  valorPrograma?: number | null;

  identificacionTipo?: string | null;
  identificacionNumero?: string | null;
  nivelEducacion?: string | null;
  tieneAcudiente?: string | null;
  acudienteNombre?: string | null;
  acudienteContacto?: string | null;
  acudienteEmail?: string | null;

  programa?: string | null;
  fechaInicio?: string | null;
  comercial?: string | null;
  sede?: string | null;
  horario?: string | null;
  grupos?: string | null;
  numeroCuotas?: string | null;
  pagoInscripcion?: string | null;
  pagoCuota1?: string | null;

  idDocKey?: string | null;
  utilityBillKey?: string | null;
  diplomaKey?: string | null;
  pagareKey?: string | null;

  // flags/extra UI
  isNew?: boolean;
  isSubOnly?: boolean;
  enrolledInCourse?: boolean;
  enrolledInCourseLabel?: 'Sí' | 'No';
  inscripcionOrigen?: 'formulario' | 'artiefy';
  carteraStatus?: 'activo' | 'inactivo' | 'no verificado';
  enrollmentStatus?:
    'Nuevo' | 'Estudiante' | 'Graduando' | 'Egresado' | 'Aplaza' | 'Retirado';
  userInscriptionDetails?: Record<string, unknown>;
}

interface CreateUserResponse {
  user: {
    id: string;
    username: string;
  };
  generatedPassword: string;
}

interface Course {
  id: string;
  title: string;
  instructor?: string | null;
  instructorName?: string | null;
}

interface ProgramsResponse {
  programs: { id: string; title: string }[];
}

interface UserProgramsResponse {
  programs: { id: string; title: string }[];
}

interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  status: string;
  selected?: boolean;
  isNew?: boolean;
  permissions?: string[]; // 👈 AGREGA ESTO
  subscriptionEndDate?: string | null;
}

type ColumnType = 'text' | 'date' | 'select';

interface Column {
  id: string;
  label: string;
  defaultVisible: boolean;
  type: ColumnType;
  options?: string[];
}

const CARTERA_FILTER_OPTIONS = ['Al día', 'En cartera', 'No verificado'];

interface SearchableSelectFieldProps {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
}

function SearchableSelectField({
  value,
  options,
  onChange,
  placeholder = 'Selecciona una opcion',
  searchPlaceholder = 'Buscar...',
  emptyMessage = 'Sin resultados',
}: SearchableSelectFieldProps) {
  const [menuIsOpen, setMenuIsOpen] = useState(false);

  const normalizedOptions = useMemo(
    () =>
      Array.from(new Set(options.filter(Boolean))).map((option) => ({
        value: option,
        label: option,
      })),
    [options]
  );

  const selectedOption =
    normalizedOptions.find((option) => option.value === value) ??
    (value ? { value, label: value } : null);

  return (
    <div className="relative">
      <Select<{ value: string; label: string }, false>
        unstyled
        isClearable
        isSearchable
        options={normalizedOptions}
        value={selectedOption}
        onChange={(option: SingleValue<{ value: string; label: string }>) =>
          onChange(option?.value ?? '')
        }
        placeholder={menuIsOpen ? searchPlaceholder : placeholder}
        noOptionsMessage={() => emptyMessage}
        menuPlacement="auto"
        menuPosition="fixed"
        menuPortalTarget={
          typeof document === 'undefined' ? undefined : document.body
        }
        menuShouldScrollIntoView={false}
        blurInputOnSelect
        tabSelectsValue={false}
        onMenuOpen={() => setMenuIsOpen(true)}
        onMenuClose={() => setMenuIsOpen(false)}
        classNames={{
          control: ({ isFocused }) =>
            `
              min-h-[3.25rem] rounded-xl border px-3 py-2 transition
              ${
                isFocused
                  ? 'border-blue-500 bg-gray-950 ring-2 ring-blue-500/40'
                  : `
                    border-gray-700 bg-gray-950/80
                    hover:border-gray-500
                  `
              }
            `,
          valueContainer: () => 'gap-2 px-0 py-0',
          placeholder: () => 'text-sm text-gray-400',
          singleValue: () => 'text-sm font-medium text-white',
          input: () => 'text-sm text-white',
          indicatorsContainer: () => 'gap-1',
          clearIndicator: () =>
            `
              cursor-pointer rounded-lg p-1.5 text-gray-400 transition
              hover:bg-gray-800 hover:text-white
            `,
          dropdownIndicator: ({ selectProps }) =>
            `
              cursor-pointer rounded-lg p-1.5 text-gray-400 transition
              hover:bg-gray-800 hover:text-white
              ${selectProps.menuIsOpen ? 'rotate-180' : ''}
            `,
          menu: () =>
            `
              mt-2 overflow-hidden rounded-2xl border border-gray-700
              bg-gray-900 shadow-2xl shadow-black/40
            `,
          menuList: () =>
            'modern-scrollbar max-h-80 space-y-1 overflow-y-auto pr-1.5 p-2',
          option: ({ isFocused, isSelected }) =>
            `
              cursor-pointer rounded-xl px-3 py-3 text-sm transition
              ${
                isSelected
                  ? 'bg-blue-600 text-white'
                  : isFocused
                    ? 'bg-gray-800 text-gray-100'
                    : 'text-gray-200'
              }
            `,
          noOptionsMessage: () => 'px-3 py-3 text-sm text-gray-400',
        }}
        styles={{
          menuPortal: (base) => ({
            ...base,
            zIndex: 80,
          }),
        }}
        components={{
          IndicatorSeparator: () => null,
        }}
      />
    </div>
  );
}

/**
 * Celda de fecha: muestra "junio 20, 2026" y al hacer clic abre el selector
 * nativo (el input type="date" siempre usa el formato del navegador).
 */
function FechaCelda({
  valor,
  onGuardar,
}: {
  valor: string;
  onGuardar: (valor: string) => void;
}) {
  const [editando, setEditando] = useState(false);

  if (editando) {
    return (
      <input
        type="date"
        autoFocus
        defaultValue={valor}
        onBlur={(e) => {
          setEditando(false);
          if (e.target.value !== valor) onGuardar(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setEditando(false);
        }}
        className="
          w-full rounded-lg border border-blue-500/40 bg-white/5 px-2 py-1
          text-xs text-gray-300
          focus:ring-1 focus:ring-blue-500/20 focus:outline-none
        "
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditando(true)}
      title="Editar fecha"
      className="
        w-full rounded-md border border-transparent px-0 py-0.5 text-left
        text-[12px] whitespace-nowrap text-white/90 transition-all duration-150
        hover:border-white/10 hover:bg-white/5
      "
    >
      {formatFechaLarga(valor) || ' '}
    </button>
  );
}

const allColumns: Column[] = [
  // Básicos
  { id: 'name', label: 'Nombre', defaultVisible: true, type: 'text' },
  { id: 'grupos', label: 'Grupos', defaultVisible: true, type: 'text' },
  { id: 'email', label: 'Correo', defaultVisible: true, type: 'text' },
  { id: 'phone', label: 'Teléfono', defaultVisible: true, type: 'text' },
  {
    id: 'identificacionTipo',
    label: 'Tipo de documento',
    defaultVisible: true,
    type: 'text',
  },
  {
    id: 'identificacionNumero',
    label: 'Número de documento',
    defaultVisible: true,
    type: 'text',
  },
  { id: 'address', label: 'Dirección', defaultVisible: false, type: 'text' },
  { id: 'country', label: 'País', defaultVisible: false, type: 'text' },
  { id: 'city', label: 'Ciudad', defaultVisible: false, type: 'text' },
  {
    id: 'birthDate',
    label: 'Fecha de nacimiento',
    defaultVisible: false,
    type: 'date',
  },

  // Estado / fechas
  {
    id: 'enrollmentStatus',
    label: 'Estado',
    defaultVisible: true,
    type: 'select',
    options: [
      'Nuevo',
      'Estudiante',
      'Graduando',
      'Egresado',
      'Aplaza',
      'Retirado',
    ],
  },
  {
    id: 'purchaseDate',
    label: 'Fecha de compra',
    defaultVisible: true,
    type: 'date',
  },
  {
    id: 'subscriptionEndDate',
    label: 'Fin Suscripción',
    defaultVisible: true,
    type: 'date',
  },

  // Cartera / origen
  {
    id: 'carteraStatus',
    label: 'Cartera',
    defaultVisible: true,
    type: 'select',
    options: CARTERA_FILTER_OPTIONS,
  },
  {
    id: 'inscripcionOrigen',
    label: 'Origen',
    defaultVisible: true,
    type: 'select',
    options: ['formulario', 'artiefy'],
  },

  // Programa / curso
  {
    id: 'programTitle',
    label: 'Programa',
    defaultVisible: true,
    type: 'select',
  },
  {
    id: 'courseTitle',
    label: 'Último curso',
    defaultVisible: true,
    type: 'select',
  },

  // Rol / plan
  {
    id: 'role',
    label: 'Rol',
    defaultVisible: false,
    type: 'select',
    options: ['estudiante', 'educador', 'admin', 'super-admin'],
  },
  {
    id: 'planType',
    label: 'Plan',
    defaultVisible: false,
    type: 'select',
    options: ['none', 'Pro', 'Premium', 'Enterprise'],
  },

  // Indicadores
  {
    id: 'enrolledInCourseLabel',
    label: '¿En curso?',
    defaultVisible: true,
    type: 'select',
    options: ['Sí', 'No'],
  },
  {
    id: 'nivelNombre',
    label: 'Nivel de educación',
    defaultVisible: false,
    type: 'text',
  },

  // 🔽 AHORA todo desde users.* (ocultas por defecto para no romper layouts)
  {
    id: 'modalidad',
    label: 'Modalidad',
    defaultVisible: false,
    type: 'select',
    options: ['virtual', 'presencial', 'híbrida'],
  },

  // ✅ Identificación (solo estos dos, eliminados los campos siempre null)

  {
    id: 'nivelEducacion',
    label: 'Nivel educación',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'tieneAcudiente',
    label: '¿Tiene acudiente?',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'acudienteNombre',
    label: 'Acudiente nombre',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'acudienteContacto',
    label: 'Acudiente contacto',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'acudienteEmail',
    label: 'Acudiente email',
    defaultVisible: false,
    type: 'text',
  },

  {
    id: 'programa',
    label: 'Programa (texto)',
    defaultVisible: true,
    type: 'text',
  },
  {
    id: 'fechaInicio',
    label: 'Fecha inicio',
    defaultVisible: true,
    type: 'date',
  },
  { id: 'comercial', label: 'Comercial', defaultVisible: true, type: 'text' },
  { id: 'sede', label: 'Sede', defaultVisible: true, type: 'text' },
  { id: 'horario', label: 'Horario', defaultVisible: true, type: 'text' },
  {
    id: 'numeroCuotas',
    label: 'N° cuotas',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'pagoInscripcion',
    label: 'Pago inscripción',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'pagoCuota1',
    label: 'Pago cuota 1',
    defaultVisible: false,
    type: 'text',
  },

  { id: 'idDocKey', label: 'ID Doc key', defaultVisible: false, type: 'text' },
  {
    id: 'utilityBillKey',
    label: 'Factura servicios key',
    defaultVisible: false,
    type: 'text',
  },
  {
    id: 'diplomaKey',
    label: 'Diploma key',
    defaultVisible: false,
    type: 'text',
  },
  { id: 'pagareKey', label: 'Pagaré key', defaultVisible: false, type: 'text' },
];

// Color del badge de "Estado" (enrollmentStatus), como en la referencia.
const COLOR_ESTADO: Record<string, string> = {
  Nuevo: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-400',
  Estudiante: 'border-sky-500/30 bg-sky-500/15 text-sky-400',
  Graduando: 'border-violet-500/30 bg-violet-500/15 text-violet-400',
  Egresado: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
  Aplaza: 'border-orange-500/30 bg-orange-500/15 text-orange-400',
  Retirado: 'border-rose-500/30 bg-rose-500/15 text-rose-400',
  Pendiente: 'border-amber-500/30 bg-amber-500/15 text-amber-400',
};

// Helper function for safe string conversion
function safeToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return value.toString();
  return JSON.stringify(value);
}

function normalizeFilterValue(value: unknown): string {
  return safeToString(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function getByPath(obj: Record<string, unknown>, path: string): unknown {
  if (!obj || !path) return '';
  return path.split('.').reduce<unknown>((acc, k) => {
    if (acc && typeof acc === 'object' && acc !== null && k in acc) {
      return (acc as Record<string, unknown>)[k];
    }
    return '';
  }, obj);
}
// Humaniza una key si quieres (UserName -> User Name). Si no, devuelve tal cual.
function humanizeKey(k: string): string {
  return k
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}

// Valor seguro para cualquier columna (incluye "userInscriptionDetails.X")
function getValueForColumn(student: Student, colId: string): unknown {
  if (colId.startsWith('userInscriptionDetails.')) {
    const key = colId.split('.')[1] ?? '';
    return student.userInscriptionDetails?.[key] ?? '';
  }
  // Soporta colId anidado (a.b.c). Si no está anidado, lee directo.
  const studentRecord = student as unknown as Record<string, unknown>;
  const direct = studentRecord[colId];
  if (direct !== undefined) return direct;
  return getByPath(studentRecord, colId);
}
// comprueba si un objeto tiene { error: string }
function isErrorResponse(x: unknown): x is { error: string } {
  return (
    typeof x === 'object' &&
    x !== null &&
    'error' in x &&
    typeof (x as Record<string, unknown>).error === 'string'
  );
}

// CustomFieldForm: declarado a nivel de módulo para evitar que se recree
// en cada render de EnrolledUsersPage (React trataría cada render como
// un componente "nuevo" causando unmount/remount y pérdida de estado).
function CustomFieldForm({
  selectedUserId,
  onSaved,
}: {
  selectedUserId?: string;
  onSaved?: () => void;
}) {
  const [fieldKey, setFieldKey] = useState('');
  const [fieldType, setFieldType] = useState('text');
  const [fieldDescription, setFieldDescription] = useState('');
  const [fieldValue, setFieldValue] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/super-admin/enroll_user_program/newTable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(selectedUserId ? { userId: selectedUserId, fieldValue } : {}),
          fieldKey,
          fieldType,
          fieldDescription,
        }),
      });

      if (res.ok) {
        alert('Columna agregada correctamente');
        setFieldKey('');
        setFieldType('text');
        setFieldDescription('');
        setFieldValue('');
        onSaved?.();
      } else {
        const json: unknown = await res.json();
        const errorData = errorResponseSchema.parse(json);
        alert('Error: ' + errorData.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error inesperado');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="
        flex flex-col gap-2
        sm:flex-row sm:items-center
      "
    >
      <input
        type="text"
        placeholder="Nombre del campo"
        value={fieldKey}
        onChange={(e) => setFieldKey(e.target.value)}
        className="
          w-full rounded border border-gray-700 bg-gray-800 p-2 transition
          focus:ring-2 focus:ring-blue-500 focus:outline-none
          sm:flex-1
        "
      />
      <input
        type="text"
        placeholder="Descripción (opcional)"
        value={fieldDescription}
        onChange={(e) => setFieldDescription(e.target.value)}
        className="
          w-full rounded border border-gray-700 bg-gray-800 p-2 transition
          focus:ring-2 focus:ring-blue-500 focus:outline-none
          sm:flex-1
        "
      />
      <select
        value={fieldType}
        onChange={(e) => setFieldType(e.target.value)}
        className="
          w-full rounded border border-gray-700 bg-gray-800 p-2 transition
          focus:ring-2 focus:ring-blue-500 focus:outline-none
          sm:flex-1
        "
      >
        <option value="text">Texto</option>
        <option value="integer">Número entero</option>
        <option value="decimal">Decimal</option>
        <option value="boolean">Booleano</option>
        <option value="date">Fecha</option>
        <option value="timestamp">Fecha y hora</option>
      </select>
      {selectedUserId && (
        <input
          type="text"
          placeholder="Valor inicial (opcional)"
          value={fieldValue}
          onChange={(e) => setFieldValue(e.target.value)}
          className="
            w-full rounded border border-gray-700 bg-gray-800 p-2 transition
            focus:ring-2 focus:ring-blue-500 focus:outline-none
            sm:flex-1
          "
        />
      )}
      <button
        disabled={loading || !fieldKey}
        onClick={handleSubmit}
        className="
          w-full rounded bg-blue-600 px-4 py-2 font-semibold transition
          hover:bg-blue-700
          disabled:opacity-50
          sm:w-auto
        "
      >
        {loading ? 'Guardando...' : 'Agregar'}
      </button>
    </div>
  );
}

// Fecha de una cuota ('YYYY-MM-DD') en formato colombiano. `new Date('2026-03-06')`
// es medianoche UTC, que en Colombia (UTC-5) cae el día anterior: la factura
// mostraba un día menos que lo guardado.
function fechaColombia(
  valor: string | number | Date | null | undefined,
  opciones?: Intl.DateTimeFormatOptions
): string {
  if (!valor) return '';
  let d: Date;
  if (typeof valor === 'number') {
    d = new Date(valor);
  } else if (valor instanceof Date) {
    d = new Date(
      valor.getUTCFullYear(),
      valor.getUTCMonth(),
      valor.getUTCDate()
    );
  } else {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
    d = m
      ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
      : new Date(valor);
  }
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('es-CO', opciones);
}

export default function EnrolledUsersPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [availableCourses, setAvailableCourses] = useState<Course[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [dynamicColumns, setDynamicColumns] = useState<Column[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [codigoPais, setCodigoPais] = useState('+57');

  const [manualEmails, setManualEmails] = useState<string[]>([]);
  const [newManualPhone, setNewManualPhone] = useState('');
  const [newManualEmail, setNewManualEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [sendWhatsapp, setSendWhatsapp] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);

  // PASO 2: estado de carga inicial de datos
  const [isLoading, setIsLoading] = useState(true);
  // PASO 2: set de índices de filas de cuota que están guardando (por índice de cuota)
  const [savingRows, setSavingRows] = useState<Set<number>>(new Set());
  // Cuotas tal como están guardadas: lo que difiera en editablePagos son
  // cambios sin guardar (fechas, método, valor).
  const [pagosBase, setPagosBase] = useState<Pago[]>([]);
  const [guardandoTodo, setGuardandoTodo] = useState(false);

  // ✅ Estados para WhatsApp separado (como en super-admin/page.tsx)
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [loadingWhatsApp, setLoadingWhatsApp] = useState(false);
  const [waSubjectText, setWaSubjectText] = useState('');
  const [waMessageText, setWaMessageText] = useState('');
  const [numerosLocales, setNumerosLocales] = useState('');
  const [waSelectedTemplate, setWaSelectedTemplate] =
    useState<string>('__TEXT_ONLY__');
  const [waVariables, setWaVariables] = useState<string[]>([]);
  const [waTemplates, setWaTemplates] = useState<
    {
      name: string;
      label: string;
      language: 'es' | 'en';
      body: string;
      example?: string[];
      status?: string;
      langCode?: string;
    }[]
  >([]);
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);
  const [showTemplatePreview, setShowTemplatePreview] = useState(false);

  const [editablePagos, setEditablePagos] = useState<Pago[]>([]);
  const { user: clerkUser } = useUser();

  // Modal de vista previa de comprobantes
  const [receiptPreview, setReceiptPreview] = useState<{
    open: boolean;
    url?: string;
    name?: string;
  }>({ open: false });

  // ✅ Estados para modal de drag & drop de comprobantes
  const [showReceiptUploadModal, setShowReceiptUploadModal] = useState(false);
  const [receiptUploadFile, setReceiptUploadFile] = useState<File | null>(null);
  const [receiptUploadDragOver, setReceiptUploadDragOver] = useState(false);

  const openReceiptPreview = (url?: string, name?: string) => {
    if (!url) return;
    setReceiptPreview({ open: true, url, name });
  };
  const closeReceiptPreview = () =>
    setReceiptPreview((p) => ({ ...p, open: false }));

  const isPdfUrl = (u?: string) => !!u && /\.pdf(\?|$)/i.test(u);

  // Reemplaza tu botón de imprimir con esta función más robusta

  // Opción 3: La más simple - usar parámetros de ventana específicos

  const handlePrint = async () => {
    // Crear ventana con parámetros específicos para que aparezca al frente
    const printWindow = window.open(
      '',
      '_blank',
      'width=800,height=600,scrollbars=yes,resizable=yes,toolbar=no,location=no,status=no,menubar=no,top=50,left=50'
    );

    const printContent = await generatePrintableHTML();

    if (!printWindow) {
      alert('No se pudo abrir la ventana de impresión.');
      return;
    }
    printWindow.document.write(printContent);
    printWindow.document.close();

    // Forzar que la ventana esté al frente
    printWindow.focus();
    printWindow.moveTo(100, 100); // Mover la ventana para asegurar visibilidad

    printWindow.onload = () => {
      setTimeout(() => {
        printWindow.focus(); // Doble enfoque para asegurar
        printWindow.print();
        printWindow.close();
      }, 300);
    };
  };

  // Esta es la función generatePrintableHTML que también necesitas:
  const getBase64FromUrl = async (url: string): Promise<string> => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error(`Error loading base64 from ${url}:`, error);
      return '';
    }
  };

  const generatePrintableHTML = async () => {
    // Obtener logos en base64
    let logo1Base64 = '';
    let logo2Base64 = '';
    try {
      logo1Base64 = await getBase64FromUrl('/artiefy-logo.png');
      logo2Base64 = await getBase64FromUrl('/logo-ponao.png');
    } catch (error) {
      console.error('Error loading logos:', error);
    }

    return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Factura de Matrícula - ${currentUser?.name}</title>
      <style>
        @page { margin: 15mm 15mm 15mm 15mm; }
        * { box-sizing: border-box; }
        body { 
          font-family: Arial, sans-serif; 
          font-size: 11px; 
          margin: 0; 
          padding: 15px; 
          color: black;
          background: white;
          line-height: 1.3;
        }
        table { 
          width: 100%; 
          border-collapse: collapse; 
          table-layout: fixed; 
          font-size: 10.5px; 
          margin-top: 12px; 
          line-height: 1.2;
        }
        th { 
          border: 1px solid black; 
          padding: 4px 6px; 
          background: #f0f0f0; 
          font-weight: bold; 
          word-break: break-word; 
          text-align: left; 
          vertical-align: top;
          font-size: 10.5px;
        }
        td { 
          border: 1px solid black; 
          padding: 4px 6px; 
          word-break: break-word; 
          vertical-align: top; 
          color: black;
          font-size: 10.5px;
        }
        .header-container {
          display: flex; 
          justify-content: space-between; 
          align-items: flex-start; 
          margin-bottom: 12px; 
          padding-bottom: 8px; 
          border-bottom: 2px solid black;
        }
        .header-logo { 
          display: flex; 
          align-items: center; 
          gap: 8px; 
          margin-bottom: 0; 
        }
        .header-logo img { 
          height: 50px; 
          width: auto; 
          object-fit: contain; 
          max-width: 160px; 
          display: block; 
        }
        .header-title {
          text-align: right;
        }
        .header-title p {
          font-size: 11px;
          margin: 2px 0;
          color: black;
        }
        .header-title h2 {
          font-size: 15px;
          margin: 6px 0;
          color: black;
          font-weight: bold;
        }
        .info-grid { 
          display: grid; 
          grid-template-columns: 1fr 1fr; 
          gap: 2px 24px; 
          margin: 10px 0; 
          font-size: 11px; 
        }
        .info-grid p {
          margin: 3px 0;
          color: black;
        }
        .totales { 
          display: grid; 
          grid-template-columns: 1fr 1fr; 
          gap: 4px; 
          margin-top: 14px; 
          padding-top: 8px; 
          border-top: 2px solid black; 
          font-size: 12px; 
        }
        .totales p { 
          margin: 3px 0; 
          color: black;
        }
        .footer { 
          margin-top: 16px; 
          font-size: 10px; 
          color: #555; 
          border-top: 1px solid #ccc; 
          padding-top: 6px;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="header-container">
        <div class="header-logo">
          ${logo1Base64 ? `<img src="${logo1Base64}" alt="Artiefy" />` : '<div style="font-weight:bold; font-size:12px;">ARTIEFY</div>'}
          ${logo2Base64 ? `<img src="${logo2Base64}" alt="PONAO" />` : '<div style="font-weight:bold; font-size:12px;">PONAO</div>'}
        </div>
        <div class="header-title">
          <p>POLITÉCNICO NACIONAL DE ARTES Y OFICIOS</p>
          <h2>FACTURA PAGO DE MATRÍCULA</h2>
        </div>
      </div>
      
      <div class="info-grid">
        <p><strong>NOMBRE ESTUDIANTE:</strong> ${currentUser?.name ?? '-'}</p>
        <p><strong>DOCUMENTO:</strong> ${documentoCartera ?? '-'}</p>
        <p><strong>CELULAR:</strong> ${currentUser?.phone ?? '-'}</p>
        <p><strong>EMAIL:</strong> ${currentUser?.email ?? '-'}</p>
        <p><strong>PROGRAMA:</strong> ${programaCarteraTitulo ?? '-'}</p>
        <p><strong>FECHA:</strong> ${new Date().toLocaleDateString('es-CO')}</p>
        <p><strong>DIRECCIÓN:</strong> ${currentUser?.address ?? '-'}</p>
        <p><strong>CIUDAD:</strong> ${currentUser?.city ?? '-'}</p>
        <p><strong>ESTADO:</strong> ${currentUser?.carteraStatus === 'activo' ? 'Al día' : 'En cartera'}</p>
        <p><strong>FIN SUSCRIPCIÓN:</strong> ${currentUser?.subscriptionEndDate ? new Date(currentUser.subscriptionEndDate).toLocaleDateString('es-CO') : '-'}</p>
      </div>
      
      <table>
        <thead>
          <tr>
            <th style="width: 25%;">PRODUCTO</th>
            <th style="width: 8%; text-align:center;">N° PAGO</th>
            <th style="width: 18%;">FECHA PROGRAMADA</th>
            <th style="width: 18%;">FECHA REAL DE PAGO</th>
            <th style="width: 18%;">MÉTODO DE PAGO</th>
            <th style="width: 13%; text-align:right;">VALOR</th>
          </tr>
        </thead>
        <tbody>
          ${generateTableRows()}
        </tbody>
      </table>
      
      <div class="totales">
        <p><strong>PLAN / VALOR PROGRAMA:</strong> ${formatCOP(price)}</p>
        <p><strong>VALOR PAGADO:</strong> ${formatCOP(totalesFactura().pagado)}</p>
        <p style="grid-column: 1 / 2;"><strong>DEUDA RESTANTE:</strong> <span style="font-weight: bold; font-size: 13px;">${formatCOP(totalesFactura().deuda)}</span></p>
      </div>
      
      <div class="footer">
        <p style="margin: 2px 0;">Este documento es un comprobante de los pagos registrados</p>
        <p style="margin: 2px 0;">Fecha de impresión: ${new Date().toLocaleString('es-CO')}</p>
      </div>
    </body>
    </html>
  `;
  };
  // Totales de la factura: los mismos que muestra la tabla de cartera
  // (cuotas 1-12 de las filas editables contra el valor del plan).
  const totalesFactura = () => {
    const pagado = editablePagos.slice(0, 12).reduce((sum, p) => {
      const v = typeof p?.valor === 'number' ? p.valor : Number(p?.valor ?? 0);
      return sum + (Number.isFinite(v) ? v : 0);
    }, 0);
    return { pagado, deuda: Math.max(price - pagado, 0) };
  };

  const generateTableRows = () => {
    let rows = '';

    // Generar filas de cuotas (1-12)
    for (let idx = 0; idx < 12; idx++) {
      const cuotaNum = idx + 1;
      const row = editablePagos[idx] ?? {};
      const valor =
        typeof row.valor === 'number' ? row.valor : Number(row.valor ?? 0);

      rows += `
      <tr style="background:white;">
        <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">${row.concepto ?? `Cuota ${cuotaNum}`}</td>
        <td style="border:1px solid black; padding:6px; color:black; text-align:center; overflow:hidden; word-break:break-word;">${row.nro_pago ?? row.nroPago ?? cuotaNum}</td>
        <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">
          ${row.fechaPrograma ? fechaColombia(row.fechaPrograma) : '-'}
        </td>
        <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">
          ${row.fechaRealPago ? fechaColombia(row.fechaRealPago) : '-'}
        </td>
        <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">${row.metodo ?? '-'}</td>
        <td style="border:1px solid black; padding:6px; color:black; text-align:right; overflow:hidden; word-break:break-word;">${formatCOP(valor)}</td>
      </tr>
    `;
    }

    // Generar filas de conceptos especiales
    const especiales = [
      { label: 'PÓLIZA Y CARNET', idxBase: 12 },
      { label: 'UNIFORME', idxBase: 13 },
      { label: 'DERECHOS DE GRADO', idxBase: 14 },
    ];

    especiales.forEach(({ label, idxBase }) => {
      const row = editablePagos[idxBase] ?? {};
      const valor =
        typeof row.valor === 'number' ? row.valor : Number(row.valor ?? 0);

      rows += `
      <tr style="background:white;">
        <td style="border:1px solid black; padding:6px; font-weight:bold; color:black; overflow:hidden; word-break:break-word;">${row.concepto ?? label}</td>
        <td style="border:1px solid black; padding:6px; color:black; text-align:center; overflow:hidden; word-break:break-word;">${idxBase + 1}</td>
          <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">
            ${row.fechaPrograma ? fechaColombia(row.fechaPrograma) : '-'}
          </td>
          <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">
            ${row.fechaRealPago ? fechaColombia(row.fechaRealPago) : '-'}
          </td>
          <td style="border:1px solid black; padding:6px; color:black; overflow:hidden; word-break:break-word;">${row.metodo ?? '-'}</td>
          <td style="border:1px solid black; padding:6px; color:black; text-align:right; overflow:hidden; word-break:break-word;">${formatCOP(valor)}</td>
      </tr>
    `;
    });

    return rows;
  };

  void setCodigoPais;

  // === NUEVO: estados para edición de cuotas y programa actual ===
  const [currentProgramId, setCurrentProgramId] = useState<string | null>(null);

  // Reutilizamos el input global para subir comprobante por fila
  const [pendingRowForReceipt, setPendingRowForReceipt] = useState<
    number | null
  >(null);

  // Normaliza a 12 filas editables
  // 15 filas: 0..11 cuotas, 12..14 conceptos especiales
  const ensure15 = useCallback((pagos: Pago[]) => {
    const arr = [...pagos];
    while (arr.length < 15) arr.push({});
    return arr.slice(0, 15);
  }, []);

  // ⬇️ Pega esto dentro del componente, donde hoy declaras ESPECIALES
  const ESPECIALES = useMemo(
    () =>
      [
        { label: 'PÓLIZA Y CARNET', idxBase: 12, nroPago: 13 },
        { label: 'UNIFORME', idxBase: 13, nroPago: 14 },
        { label: 'DERECHOS DE GRADO', idxBase: 14, nroPago: 15 },
      ] as const,
    []
  );

  const isEspecialIndex = (idx: number) => idx >= 12 && idx <= 14;
  const labelForIndex = (idx: number) =>
    ESPECIALES.find((e) => e.idxBase === idx)?.label ?? `Especial ${idx - 11}`;
  const nroPagoForIndex = (idx: number) =>
    ESPECIALES.find((e) => e.idxBase === idx)?.nroPago ?? idx + 1;

  // ✅ Helpers de lectura segura
  const asRec = (x: unknown): Record<string, unknown> =>
    x && typeof x === 'object' ? (x as Record<string, unknown>) : {};

  const getStr = (o: Record<string, unknown>, k: string): string =>
    typeof o[k] === 'string' ? (o[k] as string) : '';

  const getNum = (o: Record<string, unknown>, k: string): number => {
    const v = o[k];
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    if (typeof v === 'string') {
      const n = Number(v);
      return Number.isFinite(n) ? n : NaN;
    }
    return NaN;
  };
  const toISODateLike = useCallback(
    (value?: string | number | Date | null): string => {
      if (!value && value !== 0) return '';
      const d =
        typeof value === 'string' || typeof value === 'number'
          ? new Date(value)
          : value instanceof Date
            ? value
            : null;
      return d && !isNaN(d.getTime()) ? d.toISOString().split('T')[0] : '';
    },
    [] // 👈 no depende de nada externo; estable entre renders
  );

  // ⛳️ CONVIERTE esta función en useCallback para estabilizar referencia (ayuda con el useEffect)
  const mapPagosToEditable = useCallback(
    (pagosFromApi: unknown[]): Pago[] => {
      const slots: Pago[] = Array.from({ length: 15 }, () => ({}) as Pago);

      for (const raw of pagosFromApi ?? []) {
        const p = asRec(raw) as Record<string, unknown>;

        const conceptoUC = getStr(p, 'concepto').toUpperCase().trim();

        // nroPago puede venir con varios nombres (y a veces como "index" 0-based)
        const nroPagoNum = (() => {
          const n1 = getNum(p, 'nroPago');
          if (Number.isFinite(n1)) return n1;
          const n2 = getNum(p, 'nro_pago');
          if (Number.isFinite(n2)) return n2;
          const n3 = getNum(p, 'numero');
          if (Number.isFinite(n3)) return n3;
          const idx0 = getNum(p, 'index'); // 👈 NUEVO
          if (Number.isFinite(idx0)) return idx0 + 1; //    convertir 0-based → 1..12
          return NaN;
        })();

        // ¿especial?
        const esp = ESPECIALES.find((e) => e.label === conceptoUC);
        if (esp) {
          const idx = esp.idxBase; // 👈 este sí existe en ESPECIALES
          slots[idx] = {
            concepto: getStr(p, 'concepto') || esp.label,
            nro_pago: Number.isFinite(getNum(p, 'nroPago'))
              ? getNum(p, 'nroPago')
              : Number.isFinite(getNum(p, 'nro_pago'))
                ? getNum(p, 'nro_pago')
                : esp.nroPago,
            fechaPrograma: ((): string => {
              const f = p.fechaPrograma;
              return typeof f === 'string' ||
                typeof f === 'number' ||
                f instanceof Date
                ? String(f)
                : '';
            })(),
            fechaRealPago: ((): string => {
              const f = p.fechaRealPago;
              return typeof f === 'string' ||
                typeof f === 'number' ||
                f instanceof Date
                ? String(f)
                : '';
            })(),
            metodo: getStr(p, 'metodo') || getStr(p, 'metodoPago'),
            valor: Number.isFinite(getNum(p, 'valor')) ? getNum(p, 'valor') : 0,
            receiptUrl: getStr(p, 'receiptUrl') || undefined,
            receiptName: getStr(p, 'receiptName') || undefined,
            receiptVerified: ((): boolean => {
              const v = p.receiptVerified;
              return typeof v === 'boolean' ? v : false;
            })(),
            verifiedReceiptUrl: getStr(p, 'verifiedReceiptUrl') || undefined,
            verifiedReceiptName: getStr(p, 'verifiedReceiptName') || undefined,
          };
          continue;
        }

        // cuotas 1..12
        if (
          Number.isFinite(nroPagoNum) &&
          nroPagoNum >= 1 &&
          nroPagoNum <= 12
        ) {
          const idx = nroPagoNum - 1;
          slots[idx] = {
            concepto: getStr(p, 'concepto') || `Cuota ${idx + 1}`,
            nro_pago: nroPagoNum,
            fechaPrograma: ((): string => {
              const f = p.fechaPrograma ?? p.fecha;
              return typeof f === 'string' ||
                typeof f === 'number' ||
                f instanceof Date
                ? String(f)
                : '';
            })(),
            fechaRealPago: ((): string => {
              const f = p.fechaRealPago;
              return typeof f === 'string' ||
                typeof f === 'number' ||
                f instanceof Date
                ? String(f)
                : '';
            })(),
            metodo: getStr(p, 'metodo') || getStr(p, 'metodoPago'),
            valor: Number.isFinite(getNum(p, 'valor')) ? getNum(p, 'valor') : 0,
            receiptUrl: getStr(p, 'receiptUrl') || undefined,
            receiptName: getStr(p, 'receiptName') || undefined,
            receiptVerified: ((): boolean => {
              const v = p.receiptVerified;
              return typeof v === 'boolean' ? v : false;
            })(),
            verifiedReceiptUrl: getStr(p, 'verifiedReceiptUrl') || undefined,
            verifiedReceiptName: getStr(p, 'verifiedReceiptName') || undefined,
          };
        }
      }

      return ensure15(slots);
    },
    [ensure15, ESPECIALES]
  );

  const daysInMonthUTC = useCallback((year: number, month0: number) => {
    return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  }, []);

  const addMonthsKeepingDay = useCallback(
    (iso: string, monthsToAdd: number) => {
      if (!iso) return '';
      const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
      if (!y || !m || !d) return '';

      const targetMonth0 = m - 1 + monthsToAdd;
      const targetYear = y + Math.floor(targetMonth0 / 12);
      const targetMonthFixed0 = ((targetMonth0 % 12) + 12) % 12;

      const dim = daysInMonthUTC(targetYear, targetMonthFixed0);
      const day = Math.min(d, dim);

      const mm = String(targetMonthFixed0 + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return `${targetYear}-${mm}-${dd}`;
    },
    [daysInMonthUTC]
  );

  // El input muestra el valor en pesos ("$ 1.200.000"): los puntos son de
  // miles, no decimales, así que solo se toman los dígitos. Antes "1.0000" se
  // leía como 1 y el valor volvía a empezar al escribir.
  function fromCurrencyInput(v: string) {
    const digitos = v.replace(/\D/g, '');
    return digitos ? parseInt(digitos, 10) : 0;
  }

  function handleCuotaChange(index: number, field: keyof Pago, value: string) {
    setEditablePagos((prev) => {
      const next = [...prev];
      const current: Pago = { ...(next[index] ?? {}) };

      if (field === 'fechaPrograma') {
        current.fechaPrograma = value || null;
        next[index] = current;

        // Autocompletar fechas siguientes en cascada
        if (value) {
          let base = value;
          for (let i = index + 1; i < 12; i++) {
            const r: Pago = { ...(next[i] ?? {}) };
            // Solo autocompleta si la fecha está vacía
            const hasFecha =
              typeof r.fechaPrograma === 'string' &&
              r.fechaPrograma.trim().length > 0;
            if (!hasFecha) {
              r.fechaPrograma = addMonthsKeepingDay(base, 1);
              next[i] = r;
              base = r.fechaPrograma; // La nueva base es la recién asignada
            } else {
              // Si ya hay una fecha, la usamos como base para la siguiente
              base = r.fechaPrograma as string;
            }
          }
        }
        return next;
      }

      if (field === 'fechaRealPago') {
        current.fechaRealPago = value || null;
        next[index] = current;
        return next;
      }

      if (field === 'valor') {
        current.valor = fromCurrencyInput(value);
        next[index] = current;
        return next;
      }

      if (field === 'nro_pago') {
        const asNum = Number(value);
        current.nro_pago = Number.isFinite(asNum) ? asNum : value;
        next[index] = current;
        return next;
      }

      if (field === 'nroPago') {
        const asNum = Number(value);
        current.nroPago = Number.isFinite(asNum) ? asNum : value;
        next[index] = current;
        return next;
      }

      // Campos de texto conocidos
      if (field === 'concepto') {
        current.concepto = value || null;
      } else if (field === 'metodo') {
        current.metodo = value || null;
      } else if (field === 'receiptUrl') {
        current.receiptUrl = value || undefined;
      } else if (field === 'receiptName') {
        current.receiptName = value || undefined;
      }

      next[index] = current;
      return next;
    });
  }

  // silencioso: lo usa "Guardar todo" (sin alertas ni recarga por fila).
  async function savePagoRow(
    index: number,
    silencioso = false
  ): Promise<boolean> {
    if (!carteraUserId) {
      if (!silencioso) alert('Falta userId');
      return false;
    }

    const row = editablePagos[index] ?? {};
    const fechaStr = toISODateLike(row.fechaPrograma);
    const fechaRealPagoStr = toISODateLike(row.fechaRealPago);

    if (!fechaStr) {
      // Antes la fila quedaba en "Guardando…" para siempre.
      if (!silencioso)
        alert('La fecha programada es obligatoria para guardar.');
      return false;
    }

    // PASO 2: marcar la fila como guardando
    setSavingRows((prev) => new Set(prev).add(index));

    const especial = isEspecialIndex(index);
    // `||`: un concepto vacío también usa el nombre por defecto (con `??` se
    // guardaba vacío).
    const concepto =
      (row.concepto && String(row.concepto).trim()) ||
      (especial ? labelForIndex(index) : `Cuota ${index + 1}`);
    const nro_pago = Number(
      row.nro_pago ??
        row.nroPago ??
        (especial ? nroPagoForIndex(index) : index + 1)
    );

    try {
      const res = await fetch(
        '/api/super-admin/enroll_user_program/programsUser/pagos',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: carteraUserId,
            programId: currentProgramId ? Number(currentProgramId) : null,
            index,
            concepto,
            nro_pago,
            fechaPrograma: fechaStr,
            fechaRealPago: fechaRealPagoStr || null,
            metodo: row.metodo ?? '',
            valor: Number(
              typeof row.valor === 'number' ? row.valor : (row.valor ?? 0)
            ),
          }),
        }
      );

      if (!res.ok) {
        const data: unknown = await res.json().catch(() => ({}));
        const msg = isErrorResponse(data) ? data.error : 'No se pudo guardar.';
        if (!silencioso) alert(msg);
        return false;
      }

      const saveData: unknown = await res.json().catch(() => ({}));
      const nuevaSubscriptionEndDate =
        typeof saveData === 'object' &&
        saveData !== null &&
        'subscriptionEndDate' in saveData
          ? ((saveData as { subscriptionEndDate: string | null })
              .subscriptionEndDate ?? null)
          : null;

      // Actualiza la tabla general de estudiantes con la nueva fecha fin,
      // sin esperar a un refresh manual de la página.
      setStudents((prev) =>
        prev.map((s) =>
          s.id === carteraUserId
            ? { ...s, subscriptionEndDate: nuevaSubscriptionEndDate }
            : s
        )
      );

      if (silencioso) return true;

      // 👇 CAMBIO: Guardar el estado actual de fechas autocompletadas
      const currentFechas = editablePagos.map((p) => p.fechaPrograma);

      const pagosRefrescados = await fetchPagosUsuarioPrograma(
        carteraUserId,
        String(currentProgramId)
      );

      const pagosActualizados = mapPagosToEditable(pagosRefrescados);

      // 👇 NUEVO: Restaurar las fechas autocompletadas que no están en el backend
      const pagosMerged = pagosActualizados.map((p, idx) => {
        // Si la fechaPrograma está vacía en el backend pero la teníamos autocompletada, mantenerla
        if (!p.fechaPrograma && currentFechas[idx]) {
          return { ...p, fechaPrograma: currentFechas[idx] };
        }
        return p;
      });

      // Solo esta fila pasa a "guardada"; las demás conservan sus cambios.
      setPagosBase((prev) => {
        const next = [...prev];
        next[index] = pagosMerged[index] ?? {};
        return next;
      });
      setEditablePagos((prev) =>
        prev.map((p, i) => (i === index ? (pagosMerged[i] ?? p) : p))
      );
      alert('✅ Guardado');
      return true;
    } catch (e) {
      console.error(e);
      if (!silencioso) alert('Error de red al guardar.');
      return false;
    } finally {
      // PASO 2: quitar la fila del set de guardando
      setSavingRows((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
  }
  // Guarda la cuota (crea o actualiza) antes de subirle un comprobante.
  const asegurarCuotaGuardada = async (index: number) => {
    if (!toISODateLike(editablePagos[index]?.fechaPrograma)) {
      alert(
        'Pon la fecha programada de la cuota antes de subir el comprobante.'
      );
      return false;
    }
    const ok = await savePagoRow(index, true);
    if (!ok)
      alert('No se pudo guardar la cuota antes de subir el comprobante.');
    return ok;
  };
  const onReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || pendingRowForReceipt === null || !carteraUserId) {
      e.target.value = '';
      return;
    }
    if (!currentProgramId) {
      // Antes se cancelaba sin decir nada.
      alert(
        'Este estudiante no tiene programa: no se puede subir el comprobante.'
      );
      e.target.value = '';
      return;
    }
    // El comprobante va a una cuota que exista: se guarda antes (si no, el
    // servidor respondía "No existe esa cuota").
    if (!(await asegurarCuotaGuardada(pendingRowForReceipt))) {
      e.target.value = '';
      return;
    }

    try {
      const fd = new FormData();
      fd.append('userId', carteraUserId);
      fd.append('programId', String(currentProgramId));
      fd.append('index', String(pendingRowForReceipt)); // el backend convierte a nroPago = index+1
      fd.append('receipt', f, f.name);

      const res = await fetch(
        '/api/super-admin/enroll_user_program/programsUser/pagos',
        { method: 'POST', body: fd }
      );

      const data: unknown = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = isErrorResponse(data)
          ? data.error
          : 'No se pudo subir el comprobante';
        alert(msg);
        return;
      }

      // refresca pagos y normaliza
      const pagosRefrescados = await fetchPagosUsuarioPrograma(
        carteraUserId,
        String(currentProgramId)
      );
      {
        const base = mapPagosToEditable(pagosRefrescados);
        setPagosBase(base);
        setEditablePagos(base);
      }
      alert('✅ Comprobante subido');
    } catch (err) {
      console.error(err);
      alert('Error al subir comprobante');
    } finally {
      setPendingRowForReceipt(null);
      e.target.value = '';
    }
  };

  const [filters, setFilters] = useState({
    name: '',
    email: '',
    subscriptionStatus: '',
    enrollmentStatus: '',
    purchaseDateFrom: '',
    purchaseDateTo: '',
  });

  // Opciones de estado de inscripción
  const enrollmentStatusOptions = useMemo(
    () => [
      'Nuevo',
      'Estudiante',
      'Graduando',
      'Egresado',
      'Aplaza',
      'Retirado',
    ],
    []
  );

  const enrollmentStatusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    enrollmentStatusOptions.forEach((status) => {
      counts[status] = students.filter((s) => {
        const studentStatus = (s.enrollmentStatus ?? '').trim();
        return studentStatus === status;
      }).length;
    });
    return counts;
  }, [students, enrollmentStatusOptions]);

  function formatCOP(n = 0) {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(n || 0);
  }

  // Filas que se pintan por "página" del scroll infinito. Con la tabla de
  // alto fijo tienen que alcanzar a llenarla para que aparezca el scroll.
  const [limit] = useState(50);
  const [filteredCourseResults, setFilteredCourseResults] = useState<Course[]>(
    []
  );
  const [visibleColumns, setVisibleColumns] = useState<string[]>(
    allColumns.filter((c) => c.defaultVisible).map((c) => c.id)
  );
  const [users, setUsers] = useState<User[]>([]);

  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(
    {}
  );
  const [columnFiltersMulti, setColumnFiltersMulti] = useState<
    Record<string, string[]>
  >({});
  const [showColumnSelector, setShowColumnSelector] = useState(false);
  const [selectedPrograms, setSelectedPrograms] = useState<string[]>([]);
  // Opciones únicas de programas
  const programOptions = useMemo(
    () =>
      Array.from(new Set(students.flatMap((s) => s.programTitles ?? [])))
        .map((t) => String(t ?? '').trim())
        .filter(Boolean),
    [students]
  );

  // Estado/UI del multiselect
  const [programQuery, setProgramQuery] = useState('');
  const [programOpen, setProgramOpen] = useState(false);
  const programRef = useRef<HTMLDivElement>(null);

  // Lista filtrada (excluye ya seleccionados mientras escribes)
  const filteredProgramOptions = useMemo(
    () =>
      programOptions.filter(
        (o) =>
          normalizeFilterValue(o).includes(
            normalizeFilterValue(programQuery)
          ) && !selectedPrograms.includes(o)
      ),
    [programOptions, programQuery, selectedPrograms]
  );

  // Handlers
  const toggleProgram = (val: string) =>
    setSelectedPrograms((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  const removeProgram = (val: string) =>
    setSelectedPrograms((prev) => prev.filter((v) => v !== val));

  // Cerrar al hacer click fuera
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!programRef.current) return;
      if (!programRef.current.contains(e.target as Node)) setProgramOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const [programs, setPrograms] = useState<{ id: string; title: string }[]>([]);
  const [userPrograms, setUserPrograms] = useState<
    { id: string; title: string }[]
  >([]);
  const [showUserProgramsModal, setShowUserProgramsModal] = useState(false);
  // Pagos del estudiante registrados en OTROS programas (p. ej. si cambió de
  // programa): la cartera avisa y deja verlos con un selector, sin moverlos.
  const [pagosOtrosProgramas, setPagosOtrosProgramas] = useState<
    { id: string; title: string; cuotas: number; total: number }[]
  >([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  // Dentro de EnrolledUsersPage, antes del return:
  const currentUser = currentUserId
    ? students.find((s) => s.id === currentUserId)
    : undefined;
  // Documento para la cartera y la factura: el mismo de la columna "Número de
  // documento" de la lista (con su tipo); `document` es el campo viejo.
  const numeroDocumentoCartera =
    currentUser?.identificacionNumero?.trim() ||
    currentUser?.document?.trim() ||
    null;
  const documentoCartera = numeroDocumentoCartera
    ? [currentUser?.identificacionTipo?.trim(), numeroDocumentoCartera]
        .filter(Boolean)
        .join(' ')
    : null;
  // Estado de cartera que respeta la regla del "último pago del mes no verificado".
  // Plain derived value (not useMemo): it's a cheap string computation read
  // once for display, and `currentUser` isn't a referentially-stable value
  // the compiler can safely treat as a memoization dependency.
  const estadoCarteraUI = (() => {
    // Estado base según el dato que ya trae el usuario
    const base =
      currentUser?.carteraStatus === 'activo' ? 'Al día' : 'En cartera';

    // Si no hay pagos cargados aún, mostramos el base
    if (!editablePagos || editablePagos.length === 0) return base;

    // Filtramos pagos del MES actual que tengan algún valor (>0) y fecha válida
    const hoy = new Date();
    const y = hoy.getFullYear();
    const m = hoy.getMonth();

    const pagosMesActual = editablePagos.filter((p) => {
      const f = p?.fechaPrograma ? new Date(String(p.fechaPrograma)) : null;
      const v = typeof p?.valor === 'number' ? p.valor : Number(p?.valor ?? 0);
      return (
        f &&
        !isNaN(f.getTime()) &&
        f.getFullYear() === y &&
        f.getMonth() === m &&
        v > 0
      );
    });

    if (pagosMesActual.length === 0) {
      // No hay pago en el mes → no cambia nada
      return base;
    }

    // Tomamos el ÚLTIMO pago del mes por fecha
    const ultimoPagoMes = [...pagosMesActual].sort(
      (a, b) =>
        new Date(String(a.fechaPrograma)).getTime() -
        new Date(String(b.fechaPrograma)).getTime()
    )[pagosMesActual.length - 1];

    // Regla: si tiene pago y el verificado dice "No verificado", mostramos "No verificado"
    if (
      ultimoPagoMes &&
      (ultimoPagoMes.valor as number) > 0 &&
      ultimoPagoMes.receiptUrl && // hay comprobante subido
      ultimoPagoMes.receiptVerified === false
    ) {
      return 'No verificado';
    }

    return base;
  })();

  const [userCourses, setUserCourses] = useState<
    {
      id: string;
      title: string;
      instructor?: string | null;
      instructorName?: string | null;
    }[]
  >([]);
  const [showUserCoursesModal, setShowUserCoursesModal] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [newUser, setNewUser] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'estudiante',
  });
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };
  void notification;
  const [creatingUser, setCreatingUser] = useState(false);
  const [infoDialogOpen, setInfoDialogOpen] = useState(false);
  const [infoDialogTitle, setInfoDialogTitle] = useState('');
  const [infoDialogMessage, setInfoDialogMessage] = useState('');

  // ✅ Estados para filtro avanzado tipo Excel
  const [advancedFilterOpen, setAdvancedFilterOpen] = useState<string | null>(
    null
  );
  const [advancedFilterMenuPos, setAdvancedFilterMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [advancedFilters, setAdvancedFilters] = useState<
    Record<string, string[]>
  >({});

  const [showMassiveEditModal, setShowMassiveEditModal] = useState(false);
  const [isSavingMassiveEdit, setIsSavingMassiveEdit] = useState(false);
  const [massiveEditFields, setMassiveEditFields] = useState<
    Record<string, string>
  >({});
  const [selectedMassiveFields, setSelectedMassiveFields] = useState<string[]>(
    []
  );
  // Tipos fuertes para pagos/cartera
  interface Pago {
    concepto?: string | null;
    nro_pago?: string | number | null;
    nroPago?: string | number | null;
    fechaPrograma?: string | number | Date | null; // renombrado
    fechaRealPago?: string | number | Date | null; // nuevo campo
    metodo?: string | null;
    valor?: string | number | null;
    receiptUrl?: string;
    receiptName?: string;
    receiptVerified?: boolean;
    verifiedReceiptUrl?: string;
    verifiedReceiptName?: string;
  }

  interface CarteraInfo {
    programaPrice: number;
    pagosUsuarioPrograma: Pago[];
    totalPagado: number;
    deuda: number;
    carnetPolizaUniforme: number; // obligatorio
    derechosGrado: number; // obligatorio
    planType?: string; // opcional
  }

  const shouldMarkNoVerificado = useCallback((arr: Pago[] = []): boolean => {
    const hoy = new Date();
    const y = hoy.getFullYear();
    const m = hoy.getMonth();

    const pagosMes = arr.filter((p) => {
      const f = p?.fechaPrograma ? new Date(String(p.fechaPrograma)) : null;
      const v = typeof p?.valor === 'number' ? p.valor : Number(p?.valor ?? 0);
      return (
        f &&
        !isNaN(f.getTime()) &&
        f.getFullYear() === y &&
        f.getMonth() === m &&
        v > 0
      );
    });

    if (pagosMes.length === 0) return false;

    const ultimo = [...pagosMes].sort(
      (a, b) =>
        new Date(String(a.fechaPrograma)).getTime() -
        new Date(String(b.fechaPrograma)).getTime()
    )[pagosMes.length - 1];

    return Boolean(ultimo?.receiptUrl) && ultimo?.receiptVerified === false;
  }, []);

  const getCarteraUiStatus = useCallback(
    (
      rawStatus?: Student['carteraStatus'] | null,
      pagos: Pago[] = []
    ): 'Al día' | 'En cartera' | 'No verificado' => {
      if (rawStatus === 'no verificado' || shouldMarkNoVerificado(pagos)) {
        return 'No verificado';
      }

      return rawStatus === 'activo' ? 'Al día' : 'En cartera';
    },
    [shouldMarkNoVerificado]
  );

  // Ahora el estado usa exactamente CarteraInfo
  const [carteraInfo, setCarteraInfo] = useState<CarteraInfo>({
    programaPrice: 0,
    pagosUsuarioPrograma: [],
    totalPagado: 0,
    deuda: 0,
    carnetPolizaUniforme: 0, // inicializado
    derechosGrado: 0, // inicializado
    planType: undefined,
  });

  async function fetchUserCourses(userId: string) {
    const res = await fetch(
      `/api/super-admin/enroll_user_program/coursesUser?userId=${userId}`
    );
    if (!res.ok) throw new Error('Error cargando cursos');
    const data = (await res.json()) as {
      courses: {
        id: string;
        title: string;
        instructor?: string | null;
        instructorName?: string | null;
      }[];
    };
    // des-duplicar y sanitizar
    const unique = Array.from(
      new Map(data.courses.map((c) => [c.id, c])).values()
    ).map((c) => ({
      id: c.id,
      title: c.title,
      instructor: c.instructor ?? undefined,
      instructorName: c.instructorName ?? undefined,
    }));
    setUserCourses(unique);
  }

  const DEFAULT_CUOTAS = 12;
  const DEFAULT_VALOR = 150000;

  const [price, setPrice] = useState<number>(0);
  // Resumen visual de la cartera (solo lectura): lo pagado en las 12 cuotas.
  const pagadoCuotasCartera = editablePagos.slice(0, 12).reduce((sum, p) => {
    const v = typeof p?.valor === 'number' ? p.valor : Number(p?.valor ?? 0);
    return sum + (Number.isFinite(v) ? v : 0);
  }, 0);
  const cuotasPagadasCartera = editablePagos
    .slice(0, 12)
    .filter((p) => Number(p?.valor ?? 0) > 0).length;
  // Valor a pagar por cuota (programa ÷ 12) y la próxima cuota con saldo.
  const valorCuotaCartera = price > 0 ? Math.round(price / 12) : 0;
  const restanteCartera = Math.max(price - pagadoCuotasCartera, 0);
  const proximaCuotaCartera = (() => {
    if (valorCuotaCartera <= 0 || restanteCartera <= 0) return null;
    for (let i = 0; i < 12; i++) {
      const p = editablePagos[i];
      const pagado = Number(p?.valor ?? 0) || 0;
      if (pagado < valorCuotaCartera) {
        return {
          numero: i + 1,
          fecha: p?.fechaPrograma as string | Date | null | undefined,
          valor: Math.min(valorCuotaCartera - pagado, restanteCartera),
        };
      }
    }
    return null;
  })();
  const avanceCartera =
    price > 0
      ? Math.min(100, Math.round((pagadoCuotasCartera / price) * 100))
      : 0;

  useEffect(() => {
    // Solo actualizar el precio, sin tocar editablePagos
    if (carteraInfo?.programaPrice) {
      setPrice(carteraInfo.programaPrice);
    } else {
      setPrice(DEFAULT_CUOTAS * DEFAULT_VALOR);
    }
  }, [carteraInfo]);

  // El column selector se cierra únicamente a través del overlay, botón ✕ o Listo
  // (no con click-outside, porque el panel es fixed y está fuera de containerRef)
  // Cerrar dropdowns de multiselect al hacer clic fuera
  useEffect(() => {
    function handleClickOutsideMulti(e: MouseEvent) {
      const target = e.target as HTMLElement;

      // No cerrar si se hace clic dentro de un dropdown multiselect
      if (target.closest('[id^="multi-"]')) return;

      // Cerrar todos los dropdowns si se hace clic fuera
      document.querySelectorAll('[id^="multi-"]').forEach((el) => {
        el.classList.add('hidden');
      });
    }
    document.addEventListener('mousedown', handleClickOutsideMulti);
    return () =>
      document.removeEventListener('mousedown', handleClickOutsideMulti);
  }, []);

  async function fetchPagosUsuarioPrograma(
    userId: string,
    programId: string
  ): Promise<Pago[]> {
    const res = await fetch(
      `/api/super-admin/enroll_user_program/programsUser/pagos?userId=${userId}&programId=${programId}`
    );
    if (!res.ok) throw new Error('Error cargando pagos');

    const json: unknown = await res.json();

    const pagos = Array.isArray((json as { pagos?: unknown }).pagos)
      ? ((json as { pagos?: unknown }).pagos as unknown[]).map((p): Pago => {
          const r = p as Record<string, unknown>;
          return {
            concepto: typeof r.concepto === 'string' ? r.concepto : null,
            nro_pago:
              typeof r.nro_pago === 'string' || typeof r.nro_pago === 'number'
                ? r.nro_pago
                : null,
            nroPago:
              typeof r.nroPago === 'string' || typeof r.nroPago === 'number'
                ? r.nroPago
                : null,
            fechaPrograma:
              typeof r.fechaPrograma === 'string' ||
              typeof r.fechaPrograma === 'number' ||
              r.fechaPrograma instanceof Date
                ? r.fechaPrograma
                : typeof r.fecha_programa === 'string' ||
                    typeof r.fecha_programa === 'number' ||
                    r.fecha_programa instanceof Date
                  ? r.fecha_programa
                  : typeof r.fecha === 'string' ||
                      typeof r.fecha === 'number' ||
                      r.fecha instanceof Date
                    ? r.fecha
                    : null,
            fechaRealPago:
              typeof r.fechaRealPago === 'string' ||
              typeof r.fechaRealPago === 'number' ||
              r.fechaRealPago instanceof Date
                ? r.fechaRealPago
                : typeof r.fecha_real_pago === 'string' ||
                    typeof r.fecha_real_pago === 'number' ||
                    r.fecha_real_pago instanceof Date
                  ? r.fecha_real_pago
                  : null,
            metodo: typeof r.metodo === 'string' ? r.metodo : null,
            valor:
              typeof r.valor === 'string' || typeof r.valor === 'number'
                ? r.valor
                : null,

            // 👇 campos del comprobante original
            receiptUrl:
              typeof r.receiptUrl === 'string' ? r.receiptUrl : undefined,
            receiptName:
              typeof r.receiptName === 'string' ? r.receiptName : undefined,

            // 👇 NUEVOS: verificación + archivo verificado
            receiptVerified:
              typeof r.receiptVerified === 'boolean'
                ? (r.receiptVerified as boolean)
                : false,
            verifiedReceiptUrl:
              typeof r.verifiedReceiptUrl === 'string'
                ? (r.verifiedReceiptUrl as string)
                : undefined,
            verifiedReceiptName:
              typeof r.verifiedReceiptName === 'string'
                ? (r.verifiedReceiptName as string)
                : undefined,
          };
        })
      : [];

    return pagos;
  }

  useEffect(() => {
    // función asíncrona para cargar programasp
    const loadPrograms = async () => {
      try {
        const res = await fetch(
          '/api/super-admin/enroll_user_program/programsFilter'
        );
        if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
        const json = (await res.json()) as ProgramsResponse;
        setPrograms(json.programs);
      } catch (err) {
        console.error('No se pudieron cargar los programas:', err);
      }
    };

    // evitamos "floating promise"
    void loadPrograms();
  }, []);

  // ✅ Función para cargar plantillas de WhatsApp
  const loadWhatsAppTemplates = useCallback(async () => {
    try {
      setWaLoading(true);
      setWaError(null);

      interface WaGetOk {
        templates?: typeof waTemplates;
      }
      interface WaGetErr {
        error?: string;
        details?: unknown;
      }

      const res = await fetch('/api/super-admin/whatsapp', { method: 'GET' });
      const raw: unknown = await res.json();

      if (!res.ok) {
        const msg =
          (raw as WaGetErr)?.error ?? 'No se pudieron cargar las plantillas';
        setWaTemplates([]);
        setWaError(msg);
        return;
      }

      const templates = (raw as WaGetOk)?.templates ?? [];
      setWaTemplates(templates);
    } catch (err) {
      console.error('No se pudieron cargar las plantillas de WhatsApp:', err);
      setWaTemplates([]);
      setWaError('Error de red cargando plantillas');
    } finally {
      setWaLoading(false);
    }
  }, []);

  // ✅ useEffect para cargar plantillas de WhatsApp
  useEffect(() => {
    // Solo cargar si se abre el modal de WhatsApp
    if (showPhoneModal && sendWhatsapp) {
      void loadWhatsAppTemplates();
    }
  }, [showPhoneModal, sendWhatsapp, loadWhatsAppTemplates]);

  // ✅ useMemo para obtener la plantilla seleccionada (como en super-admin/page.tsx)
  const selectedWaTemplate = useMemo(
    () => waTemplates.find((t) => t.name === waSelectedTemplate) ?? null,
    [waSelectedTemplate, waTemplates]
  );

  // ✅ Helpers reutilizables y testeables (como en super-admin/page.tsx)
  const stripHtml = (html: string) =>
    html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const buildEmailsList = () =>
    Array.from(
      new Set([
        ...students
          .filter((s) => selectedStudents.includes(s.id))
          .map((s) => s.email),
        ...manualEmails,
      ])
    );

  const buildWhatsappNumbers = () => {
    if (!numerosLocales.trim()) return [];

    const onlyDigits = (s: string) => s.replace(/\D/g, '');
    const countryDigits = codigoPais.replace('+', '');

    return Array.from(
      new Set(
        numerosLocales
          .split(',')
          .map((n) => n.trim())
          .filter(Boolean)
          .map((n) => {
            const d = onlyDigits(n);
            return d.startsWith(countryDigits) ? d : countryDigits + d;
          })
          .filter((d) => d.length >= 10)
      )
    );
  };

  const columnsWithOptions = useMemo<Column[]>(() => {
    const programOptions = ['No inscrito', ...programs.map((p) => p.title)];
    const courseOptions = [
      'Sin curso',
      ...availableCourses.map((c) => c.title),
    ];

    return allColumns.map((col) => {
      if (col.id === 'programTitle') {
        return { ...col, options: programOptions };
      }
      if (col.id === 'courseTitle') {
        return { ...col, options: courseOptions };
      }
      return col;
    });
  }, [programs, availableCourses]);

  const sendEmail = async () => {
    console.log('📩 Enviando SOLO correo...');

    if (!subject.trim() || !message.trim()) {
      setNotification({
        message: 'Asunto y mensaje son obligatorios para enviar correo',
        type: 'error',
      });
      return;
    }

    const emails = buildEmailsList();
    if (emails.length === 0) {
      setNotification({
        message: 'Debes seleccionar o agregar al menos un correo',
        type: 'error',
      });
      return;
    }

    setLoadingEmail(true);
    try {
      const formData = new FormData();
      formData.append('subject', subject);
      formData.append('message', message);
      emails.forEach((email) => formData.append('emails[]', email));
      attachments.forEach((file) => formData.append('attachments', file));

      const response = await fetch('/api/super-admin/emails', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) throw new Error('Error al enviar el correo');

      console.log('✅ Correo enviado con éxito');
      setNotification({
        message: 'Correo enviado correctamente',
        type: 'success',
      });

      // Limpia SOLO lo relativo a correo
      setManualEmails([]);
      setAttachments([]);

      // OJO: NO limpiamos subject/message para que puedas reutilizarlos
    } catch (error) {
      console.error('❌ Error al enviar el correo:', error);
      setNotification({ message: 'Error al enviar el correo', type: 'error' });
    } finally {
      setLoadingEmail(false);
    }
  };

  const sendWhatsApp = async () => {
    console.log('📲 Enviando WhatsApp...');

    const whatsappNumbers = buildWhatsappNumbers();
    if (whatsappNumbers.length === 0) {
      setNotification({
        message: 'Debes ingresar al menos un número válido para WhatsApp',
        type: 'error',
      });
      return;
    }

    const WA_TEXT_ONLY = '__TEXT_ONLY__';
    const textOnly = waSelectedTemplate === WA_TEXT_ONLY;
    const useTemplate =
      Boolean(waSelectedTemplate) && !textOnly && waSelectedTemplate !== '';

    // Si NO es plantilla, exige mensaje
    if (!useTemplate && !waMessageText.trim()) {
      setNotification({
        message: 'Escribe un mensaje para WhatsApp',
        type: 'error',
      });
      return;
    }

    setLoadingWhatsApp(true);

    try {
      const selectedWaTemplate =
        waTemplates.find((t) => t.name === waSelectedTemplate) ?? null;
      const textMessage = `${waSubjectText.trim() ? waSubjectText.trim() + '\n\n' : ''}${stripHtml(waMessageText)}`;

      for (const number of whatsappNumbers) {
        const to = number;

        const body = useTemplate
          ? {
              to,
              forceTemplate: true,
              templateName: waSelectedTemplate,
              languageCode:
                selectedWaTemplate?.language === 'es' ? 'es' : 'en_US',
              variables: waVariables,
            }
          : textOnly
            ? {
                to,
                text: textMessage,
              }
            : {
                to,
                text: textMessage,
                ensureSession: true,
                sessionTemplate: 'hello_world',
                sessionLanguage: 'en_US',
              };

        const resp = await fetch('/api/super-admin/whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        const json = await resp.json().catch(() => ({}));
        console.log('📗 [WA][FRONT] Respuesta backend:', {
          status: resp.status,
          ok: resp.ok,
          json,
        });

        if (!resp.ok) {
          console.error('❌ [WA][FRONT] Error enviando WhatsApp:', json);
        }
      }

      setNotification({
        message: 'WhatsApp enviado correctamente',
        type: 'success',
      });

      // Limpieza SOLO WhatsApp
      setNumerosLocales('');
      setCodigoPais('+57');
      setWaSelectedTemplate(WA_TEXT_ONLY);
      setWaVariables([]);
      setWaSubjectText('');
      setWaMessageText('');
      setShowWhatsAppModal(false);
    } catch (error) {
      console.error('❌ Error al enviar WhatsApp:', error);
      setNotification({
        message: 'Error al enviar WhatsApp',
        type: 'error',
      });
    } finally {
      setLoadingWhatsApp(false);
    }
  };

  const totalColumns: Column[] = useMemo(
    () => [...columnsWithOptions, ...dynamicColumns],
    [columnsWithOptions, dynamicColumns]
  );
  const [successMessage, setSuccessMessage] = useState('');
  const [searchFieldTerm, setSearchFieldTerm] = useState('');
  const massiveEditableColumns = useMemo(
    () =>
      totalColumns.filter((col) => {
        if (col.id === 'enrolledInCourseLabel' || col.id === 'nivelNombre') {
          return false;
        }

        if (col.id.startsWith('userInscriptionDetails.')) {
          return false;
        }

        return true;
      }),
    [totalColumns]
  );
  const filteredColumns = massiveEditableColumns.filter((col) =>
    normalizeFilterValue(col.label).includes(
      normalizeFilterValue(searchFieldTerm)
    )
  );
  const [showCarteraModal, setShowCarteraModal] = useState(false);
  const [carteraUserId, setCarteraUserId] = useState<string | null>(null);
  const [carteraReceipt, setCarteraReceipt] = useState<File | null>(null);
  const [showCarteraReceiptUploadModal, setShowCarteraReceiptUploadModal] =
    useState(false);
  const [carteraReceiptUploadDragOver, setCarteraReceiptUploadDragOver] =
    useState(false);
  const fileInputPagoRef = useRef<HTMLInputElement>(null);
  // El programa que se está viendo en la cartera (o el primero).
  const programaId = currentProgramId ?? userPrograms?.[0]?.id;
  const tituloPrograma = (id: string | null | undefined) =>
    id == null
      ? undefined
      : (userPrograms.find((p) => String(p.id) === String(id))?.title ??
        programs.find((p) => String(p.id) === String(id))?.title ??
        pagosOtrosProgramas.find((p) => p.id === String(id))?.title);
  const programaCarteraTitulo =
    tituloPrograma(currentProgramId) ?? userPrograms?.[0]?.title;
  // Programas que se pueden ver en la cartera (inscritos + con pagos).
  const opcionesProgramaCartera = [
    ...userPrograms.map((p) => ({ id: String(p.id), title: p.title })),
    ...pagosOtrosProgramas.filter(
      (o) => !userPrograms.some((p) => String(p.id) === o.id)
    ),
    ...(currentProgramId &&
    !userPrograms.some((p) => String(p.id) === String(currentProgramId)) &&
    !pagosOtrosProgramas.some((o) => o.id === String(currentProgramId))
      ? [
          {
            id: String(currentProgramId),
            title:
              tituloPrograma(currentProgramId) ??
              `Programa #${currentProgramId}`,
          },
        ]
      : []),
  ];
  const [bulkSelectOpen, setBulkSelectOpen] = useState(false);
  const handleBulkSelect = (mode: 'visible' | 'all') => {
    setSelectedStudents((prev) => {
      const ids =
        mode === 'all'
          ? sortedStudents.map((s) => s.id) // ✅ TODOS los filtrados (incluye no visibles)
          : displayedStudents.map((s) => s.id); // ✅ SOLO visibles
      const set = new Set(prev);
      ids.forEach((id) => set.add(id));
      return Array.from(set);
    });
    setBulkSelectOpen(false);
  };

  // Cuotas con cambios sin guardar (comparadas con lo guardado).
  const claveCuota = (p?: Pago) =>
    [
      toISODateLike(p?.fechaPrograma),
      toISODateLike(p?.fechaRealPago),
      p?.metodo ?? '',
      Number(p?.valor ?? 0) || 0,
    ].join('|');
  const cuotasSinGuardar = editablePagos
    .map((p, i) => (claveCuota(p) !== claveCuota(pagosBase[i]) ? i : -1))
    .filter((i) => i >= 0);
  const nombreCuota = (i: number) =>
    isEspecialIndex(i) ? labelForIndex(i) : `Cuota ${i + 1}`;

  // Guarda de una vez todas las cuotas cambiadas (antes había que pulsar el
  // "Guardar" de cada fila, que queda escondido a la derecha de la tabla).
  const guardarTodasLasCuotas = async () => {
    if (!carteraUserId || cuotasSinGuardar.length === 0) return;
    setGuardandoTodo(true);
    const fallidas: number[] = [];
    try {
      for (const i of cuotasSinGuardar) {
        if (!(await savePagoRow(i, true))) fallidas.push(i);
      }
      const refrescados = mapPagosToEditable(
        await fetchPagosUsuarioPrograma(carteraUserId, String(currentProgramId))
      );
      const guardadas = new Set(
        cuotasSinGuardar.filter((i) => !fallidas.includes(i))
      );
      // Las guardadas toman lo del servidor; el resto queda como estaba.
      setPagosBase((prev) =>
        prev.map((p, i) => (guardadas.has(i) ? (refrescados[i] ?? p) : p))
      );
      setEditablePagos((prev) =>
        prev.map((p, i) => (guardadas.has(i) ? (refrescados[i] ?? p) : p))
      );
    } catch (e) {
      console.error(e);
    } finally {
      setGuardandoTodo(false);
    }
    if (fallidas.length > 0) {
      alert(
        `No se pudieron guardar: ${fallidas.map(nombreCuota).join(', ')}. Revisa que tengan fecha programada.`
      );
    } else {
      alert('✅ Cambios guardados');
    }
  };

  const cerrarCartera = () => {
    if (
      cuotasSinGuardar.length > 0 &&
      !confirm(
        `Hay ${cuotasSinGuardar.length} cuota(s) con cambios sin guardar. ¿Cerrar sin guardar?`
      )
    ) {
      return;
    }
    setShowCarteraModal(false);
  };

  const handleSavePrice = async () => {
    // Valor del programa del estudiante de la cartera. Antes fallaba en
    // silencio (sin programa, o error del servidor) y el "Restante" seguía
    // calculándose contra 1.800.000 sin que nadie lo notara.
    if (!carteraUserId) return;
    if (!programaId) {
      alert(
        'Este estudiante no tiene programa: no se puede guardar el valor del programa.'
      );
      return;
    }
    const res = await fetch('/api/super-admin/teams/price_program', {
      method: 'PUT', // crea o actualiza
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: carteraUserId,
        programaId: Number(programaId),
        price,
      }),
    }).catch(() => null);
    if (!res?.ok) alert('No se pudo guardar el valor del programa.');
  };

  async function fetchUserPrograms(userId: string) {
    const res = await fetch(
      `/api/super-admin/enroll_user_program/programsUser?userId=${userId}`
    );
    if (!res.ok) throw new Error('Error cargando programas');

    const data = (await res.json()) as UserProgramsResponse;
    setUserPrograms(data.programs); // deja el state como antes
    return data.programs; // 👈 DEVUELVE el array para usarlo al instante
  }

  /** Agrupa los pagos del estudiante que están en otros programas. */
  const cargarPagosOtrosProgramas = async (
    userId: string,
    programId: string | null,
    progs: { id: string; title: string }[]
  ) => {
    setPagosOtrosProgramas([]);
    try {
      // Sin programId el endpoint devuelve todos los pagos del estudiante.
      const res = await fetch(
        `/api/super-admin/enroll_user_program/programsUser/pagos?userId=${userId}&programId=null`
      );
      if (!res.ok) return;
      const json = (await res.json()) as { pagos?: Record<string, unknown>[] };
      const grupos = new Map<
        string,
        { id: string; title: string; cuotas: number; total: number }
      >();
      for (const r of json.pagos ?? []) {
        const pid = r.programaId ?? r.programa_id;
        if (pid == null) continue;
        const id = String(pid as string | number);
        if (programId != null && id === String(programId)) continue;
        const g = grupos.get(id) ?? {
          id,
          title:
            progs.find((p) => String(p.id) === id)?.title ??
            programs.find((p) => String(p.id) === id)?.title ??
            `Programa #${id}`,
          cuotas: 0,
          total: 0,
        };
        const v = Number(r.valor);
        g.cuotas++;
        g.total += Number.isFinite(v) ? v : 0;
        grupos.set(id, g);
      }
      setPagosOtrosProgramas([...grupos.values()]);
    } catch {
      // Solo es un aviso: si falla, la cartera se ve igual.
    }
  };

  const openCarteraModal = async (userId: string, programaElegido?: string) => {
    try {
      setCurrentUserId(userId);
      setCarteraUserId(userId);

      // Cargar programas/cursos en paralelo
      const [progs] = await Promise.all([
        fetchUserPrograms(userId), // devuelve { id, title }[]
        fetchUserCourses(userId),
      ]);

      // Elegir programa preferido (por título) o el primero
      const preferTitle = students.find((s) => s.id === userId)?.programTitle;
      const chosen = programaElegido
        ? (progs?.find((p) => String(p.id) === programaElegido) ?? {
            id: programaElegido,
            title: '',
          })
        : (progs?.find((p) => p.title === preferTitle) ?? progs?.[0]);
      const programId = chosen?.id ?? null;
      setCurrentProgramId(programId);
      void cargarPagosOtrosProgramas(userId, programId, progs ?? []);

      if (!programId) {
        // ⬇️ AÚN SIN PROGRAMA: igual traemos pagos (programId=null)
        setCurrentProgramId(null);

        const pagosUsuarioPrograma = await fetchPagosUsuarioPrograma(
          userId,
          'null'
        );

        // Totales básicos (sin depender de helpers externos)
        const toNum = (v: unknown) =>
          typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0;

        const totalPagado = pagosUsuarioPrograma.reduce(
          (s, p) => s + (Number.isFinite(toNum(p.valor)) ? toNum(p.valor) : 0),
          0
        );

        // Solo cuotas 1..12 para deuda
        const totalPagadoCuotas = pagosUsuarioPrograma
          .filter((p) => {
            const n = Number(p.nro_pago ?? p.nroPago ?? 0);
            return Number.isFinite(n) && n >= 1 && n <= 12;
          })
          .reduce(
            (s, p) =>
              s + (Number.isFinite(toNum(p.valor)) ? toNum(p.valor) : 0),
            0
          );

        // Usa el precio por defecto que ya manejas (12 x 150000)
        const programaPrice = DEFAULT_CUOTAS * DEFAULT_VALOR;
        const deuda = Math.max(programaPrice - totalPagadoCuotas, 0);

        setCarteraInfo({
          programaPrice,
          pagosUsuarioPrograma,
          totalPagado,
          deuda,
          carnetPolizaUniforme: 0,
          derechosGrado: 0,
          planType: undefined,
        });

        // Mapea y muestra las cuotas reales
        {
          const base = mapPagosToEditable(pagosUsuarioPrograma);
          setPagosBase(base);
          setEditablePagos(base);
        }
        // 👇 NUEVO: actualizar el chip en la lista también cuando NO hay programa
        setStudents((prev) =>
          prev.map((s) =>
            s.id === userId
              ? {
                  ...s,
                  carteraStatus: shouldMarkNoVerificado(pagosUsuarioPrograma)
                    ? 'no verificado'
                    : s.carteraStatus,
                }
              : s
          )
        );

        // Resetear el flag para permitir autocompletado en la próxima apertura
        setShowCarteraModal(true);
        return;
      }

      // ✅ Regla: si viene del backend, usar ese valor tal cual.
      // Si no viene (o no es numérico), usar 1.800.000 (12 x 150.000).
      let programaPrice = DEFAULT_VALOR * DEFAULT_CUOTAS; // 1.800.000 por defecto

      try {
        console.log('🧮 [PRICE] Fetching price_program', { userId, programId });
        const res = await fetch(
          `/api/super-admin/teams/price_program?userId=${userId}&programaId=${programId}`
        );
        console.log('🧮 [PRICE] status:', res.status);

        if (res.ok) {
          const data = (await res.json()) as { price?: number | string };
          const raw = data?.price;
          // normaliza por si llega "1.800.000" o "1,800,000"
          const normalized =
            typeof raw === 'number'
              ? raw
              : raw != null
                ? Number(String(raw).replace(/[^\d.-]/g, ''))
                : NaN;

          console.log('🧮 [PRICE] backend ->', { raw, normalized });

          if (Number.isFinite(normalized)) {
            programaPrice = normalized; // 👉 usa exactamente lo del backend (ej: 150000 o 1800000)
            console.log('✅ [PRICE] Usando precio del backend:', programaPrice);
          } else {
            programaPrice = DEFAULT_VALOR * DEFAULT_CUOTAS; // 1.800.000
            console.warn(
              '⚠️ [PRICE] Backend sin precio válido. Usando 1.800.000'
            );
          }
        } else {
          programaPrice = DEFAULT_VALOR * DEFAULT_CUOTAS; // 1.800.000
          console.warn(
            '⚠️ [PRICE] fetch NO OK. Usando 1.800.000. status=',
            res.status
          );
        }
      } catch (err) {
        programaPrice = DEFAULT_VALOR * DEFAULT_CUOTAS; // 1.800.000
        console.error('❌ [PRICE] Error de red. Usando 1.800.000', err);
      }

      console.log('🏁 [PRICE] programaPrice final:', programaPrice);

      // 2️⃣ Pagos del usuario en ese programa
      const pagosUsuarioPrograma = await fetchPagosUsuarioPrograma(
        userId,
        programId
      );

      // Total pagado (todos los registros, igual que antes)
      const totalPagado = pagosUsuarioPrograma.reduce(
        (sum: number, p: Pago) => {
          const v =
            typeof p.valor === 'string'
              ? Number(p.valor)
              : typeof p.valor === 'number'
                ? p.valor
                : 0;
          return sum + (Number.isFinite(v) ? v : 0);
        },
        0
      );

      // ➕ NUEVO: total pagado SOLO por las 12 cuotas (excluye los 3 especiales)
      const ESPECIALES = new Set([
        'PÓLIZA Y CARNET',
        'POLIZA Y CARNET', // por si viene sin tilde
        'UNIFORME',
        'DERECHOS DE GRADO',
      ]);

      const esEspecial = (p: Pago) => {
        const c = (typeof p.concepto === 'string' ? p.concepto : '')
          .toUpperCase()
          .trim();
        if (ESPECIALES.has(c)) return true;
        const n = Number(p.nro_pago ?? p.nroPago);
        return Number.isFinite(n) && n >= 13; // también excluye si viene como 13/14/15
      };

      const totalPagadoCuotas = pagosUsuarioPrograma
        .filter((p) => !esEspecial(p))
        .reduce((sum: number, p: Pago) => {
          const v =
            typeof p.valor === 'string'
              ? Number(p.valor)
              : typeof p.valor === 'number'
                ? p.valor
                : 0;
          return sum + (Number.isFinite(v) ? v : 0);
        }, 0);

      // ⬅️ Deuda = precio total - (solo cuotas)
      const deuda = Math.max(programaPrice - totalPagadoCuotas, 0);

      // Guardar en state

      // Montos detectados por concepto
      const toNumber = (v: unknown) =>
        typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0;
      const findMonto = (regex: RegExp) => {
        const pago = pagosUsuarioPrograma.find((p) =>
          (p.concepto ?? '').toLowerCase().match(regex)
        );
        return toNumber(pago?.valor);
      };
      void findMonto;

      setCarteraInfo({
        programaPrice,
        pagosUsuarioPrograma,
        totalPagado,
        deuda,
        carnetPolizaUniforme: 0, // o el valor real que corresponda
        derechosGrado: 0, // o el valor real que corresponda
        planType: undefined, // opcional
      });

      {
        const norm = mapPagosToEditable(pagosUsuarioPrograma);

        let baseIndex = norm.findIndex(
          (r) =>
            typeof r?.fechaPrograma === 'string' &&
            r.fechaPrograma.trim() !== ''
        );
        const baseISO =
          baseIndex >= 0
            ? (norm[baseIndex]!.fechaPrograma as string)
            : new Date().toISOString().split('T')[0];
        if (baseIndex < 0) baseIndex = 0;

        const next = norm.map((r, i) => {
          const hasFecha =
            typeof r?.fechaPrograma === 'string' &&
            r.fechaPrograma.trim() !== '';
          if (hasFecha) return r;
          // sólo autocompleta cuotas 0..11
          if (i <= 11)
            return {
              ...r,
              fechaPrograma: addMonthsKeepingDay(baseISO, i - baseIndex),
            };
          return r; // especiales intactos
        });

        // La base incluye las fechas autocompletadas al abrir: solo cuenta
        // como "sin guardar" lo que la persona cambie.
        setPagosBase(next);
        setEditablePagos(next);
      }

      // Abrir modal
      setShowCarteraModal(true);
    } catch (e) {
      console.error('openCarteraModal error:', e);
      alert('No se pudieron cargar los pagos.');
    }
  };

  const markCarteraActivo = async () => {
    if (!carteraUserId) return;
    const res = await fetch('/api/super-admin/enroll_user_program', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'updateCartera',
        userId: carteraUserId,
        status: 'activo',
      }),
    });
    if (res.ok) {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === carteraUserId ? { ...s, carteraStatus: 'activo' } : s
        )
      );
      setShowCarteraModal(false);
    } else {
      alert('No se pudo actualizar el estado.');
    }
  };

  // useEffect de autocompletado eliminado: openCarteraModal ya lo maneja

  // ?embed=1 (iframe desde la planilla de asistencia): solo se ven las
  // ventanas de cartera, sobre fondo transparente. Al cerrar la cartera se
  // avisa a la página que la abrió para que cierre el iframe.
  const [embebido, setEmbebido] = useState(false);
  useEffect(() => {
    if (new URL(window.location.href).searchParams.get('embed') !== '1') return;
    setEmbebido(true);
    document.documentElement.classList.add('cartera-embed');
    return () => document.documentElement.classList.remove('cartera-embed');
  }, []);
  // Modo precarga: avisa que la lista ya cargó y abre la cartera del estudiante
  // que pida la página que lo embebe (mensaje 'abrir-cartera').
  const carteraPedida = useRef<string | null>(null);
  const [carteraPedidaTick, setCarteraPedidaTick] = useState(0);
  useEffect(() => {
    if (!embebido) return;
    const alMensaje = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { type?: string; userId?: string } | null;
      if (data?.type !== 'abrir-cartera' || !data.userId) return;
      carteraPedida.current = data.userId;
      setCarteraPedidaTick((n) => n + 1);
    };
    window.addEventListener('message', alMensaje);
    return () => window.removeEventListener('message', alMensaje);
  }, [embebido]);
  // Modo embed: las 4 consultas con las que abre la cartera de un estudiante
  // se hacen de antemano (mensaje 'precalentar-cartera') y `fetch` las
  // entrega al abrir, así la ventana aparece sin esperar la red. Cada entrada
  // se usa una sola vez y caduca a los 2 minutos para no mostrar datos viejos.
  const fetchOriginal = useRef<typeof window.fetch | null>(null);
  const precalentadas = useRef(
    new Map<string, { p: Promise<Response>; at: number }>()
  );
  useEffect(() => {
    if (!embebido) return;
    const original = window.fetch.bind(window);
    fetchOriginal.current = original;
    window.fetch = (input, init) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const metodo = (init?.method ?? 'GET').toUpperCase();
      const entrada = metodo === 'GET' ? precalentadas.current.get(url) : null;
      if (entrada) {
        precalentadas.current.delete(url);
        if (Date.now() - entrada.at < 120_000) {
          return entrada.p.then((r) => r.clone());
        }
      }
      return original(input, init);
    };
    return () => {
      window.fetch = original;
      fetchOriginal.current = null;
    };
  }, [embebido]);
  const precalentarPendiente = useRef<string[]>([]);
  const [precalentarTick, setPrecalentarTick] = useState(0);
  useEffect(() => {
    if (!embebido) return;
    const alMensaje = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { type?: string; userIds?: string[] } | null;
      if (data?.type !== 'precalentar-cartera' || !data.userIds) return;
      precalentarPendiente.current = data.userIds;
      setPrecalentarTick((n) => n + 1);
    };
    window.addEventListener('message', alMensaje);
    return () => window.removeEventListener('message', alMensaje);
  }, [embebido]);
  useEffect(() => {
    const original = fetchOriginal.current;
    if (!embebido || !original || students.length === 0) return;
    const ids = precalentarPendiente.current;
    precalentarPendiente.current = [];
    if (ids.length === 0) return;
    const guardar = (url: string) => {
      const p = original(url);
      precalentadas.current.set(url, { p, at: Date.now() });
      return p;
    };
    const base = '/api/super-admin/enroll_user_program';
    void (async () => {
      for (const id of ids) {
        try {
          const rProgramas = guardar(`${base}/programsUser?userId=${id}`);
          guardar(`${base}/coursesUser?userId=${id}`);
          const res = await rProgramas;
          if (!res.ok) continue;
          const data = (await res.clone().json()) as UserProgramsResponse;
          // Mismo criterio que openCarteraModal para elegir el programa.
          const preferido = students.find((s) => s.id === id)?.programTitle;
          const elegido =
            data.programs?.find((p) => p.title === preferido) ??
            data.programs?.[0];
          const programaId = elegido?.id ?? null;
          if (programaId != null) {
            guardar(
              `/api/super-admin/teams/price_program?userId=${id}&programaId=${programaId}`
            );
          }
          guardar(
            `${base}/programsUser/pagos?userId=${id}&programId=${programaId ?? 'null'}`
          );
        } catch {
          // Si falla, al abrir se consulta normal.
        }
      }
    })();
    // students solo se lee para elegir el programa preferido.
  }, [embebido, students, precalentarTick]);
  const embedAvisadoListo = useRef(false);
  useEffect(() => {
    if (!embebido || students.length === 0) return;
    if (!embedAvisadoListo.current) {
      embedAvisadoListo.current = true;
      window.parent.postMessage(
        { type: 'cartera-embed-lista' },
        window.location.origin
      );
    }
    const id = carteraPedida.current;
    if (!id) return;
    carteraPedida.current = null;
    if (!students.some((st) => st.id === id)) {
      window.parent.postMessage(
        { type: 'cartera-cerrada', error: 'Estudiante no encontrado' },
        window.location.origin
      );
      return;
    }
    void openCarteraModal(id);
    // openCarteraModal no es estable; solo interesa cuando llega la lista o
    // un pedido nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embebido, students, carteraPedidaTick]);
  const carteraFueAbierta = useRef(false);
  useEffect(() => {
    if (!embebido) return;
    if (showCarteraModal) {
      carteraFueAbierta.current = true;
      window.parent.postMessage(
        { type: 'cartera-abierta' },
        window.location.origin
      );
      return;
    }
    if (carteraFueAbierta.current) {
      window.parent.postMessage(
        { type: 'cartera-cerrada' },
        window.location.origin
      );
    }
  }, [embebido, showCarteraModal]);

  // ?cartera=<userId> (p. ej. desde la planilla de un grupo): abre la ventana
  // de cartera de ese estudiante apenas carga la lista, una sola vez.
  // Filtros por columna en la cabecera: ocultos por defecto (diseño limpio).
  const [mostrarFiltrosCol, setMostrarFiltrosCol] = useState(false);

  const carteraDesdeUrl = useRef(false);
  useEffect(() => {
    if (carteraDesdeUrl.current || students.length === 0) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get('cartera');
    if (!id) return;
    carteraDesdeUrl.current = true;
    if (!students.some((st) => st.id === id)) {
      if (url.searchParams.get('embed') === '1') {
        window.parent.postMessage(
          { type: 'cartera-cerrada', error: 'Estudiante no encontrado' },
          window.location.origin
        );
      }
      return;
    }
    url.searchParams.delete('cartera');
    window.history.replaceState(null, '', url.toString());
    void openCarteraModal(id);
    // openCarteraModal no es estable; solo interesa cuando llega la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students]);
  useEffect(() => {
    localStorage.setItem('visibleColumns', JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/super-admin/enroll_user_program');
      const json: unknown = await res.json();
      const data = apiResponseSchema.parse(json);

      // ⚠️ programTitle puede venir null: sácalos del Map
      const enrolledMap = new Map<string, string>(
        data.enrolledUsers
          .filter((u) => !!u.programTitle)
          .map((u) => [u.id, u.programTitle!])
      );

      const studentsFilteredByRole: Student[] = data.students
        .filter((s) => s.role === 'estudiante')
        .map((s) => {
          const showNOW = !!s.isSubOnly;

          const enrolledInCourseLabel: 'Sí' | 'No' = s.enrolledInCourse
            ? 'Sí'
            : 'No';

          const displayName = s.isNew ? `${s.name} (NEW)` : s.name;

          const computedByDate: 'activo' | 'inactivo' =
            s.subscriptionEndDate &&
            new Date(s.subscriptionEndDate) >= new Date()
              ? 'activo'
              : 'inactivo';

          const validEnrollmentStatuses = [
            'Nuevo',
            'Estudiante',
            'Graduando',
            'Egresado',
            'Aplaza',
            'Retirado',
          ];
          const trimmedEnrollmentStatus = (s.enrollmentStatus ?? '')
            .toString()
            .trim();
          const enrollmentStatusValue = validEnrollmentStatuses.includes(
            trimmedEnrollmentStatus
          )
            ? (trimmedEnrollmentStatus as
                | 'Nuevo'
                | 'Estudiante'
                | 'Graduando'
                | 'Egresado'
                | 'Aplaza'
                | 'Retirado')
            : 'Nuevo';

          const obj: Student = {
            ...s,
            name: displayName,
            programTitle: showNOW
              ? 'NOW'
              : (enrolledMap.get(s.id) ?? 'No inscrito'),
            courseTitle: showNOW ? 'NOW' : (s.courseTitle ?? 'Sin curso'),
            enrolledInCourseLabel,
            nivelNombre: s.nivelNombre ?? 'No definido',
            planType: s.planType ?? undefined,
            inscripcionOrigen: (s.inscripcionOrigen ?? 'artiefy') as
              'formulario' | 'artiefy',
            carteraStatus: (s.carteraStatus ?? computedByDate) as
              'activo' | 'inactivo' | 'no verificado',
            // Aseguramos que subscriptionEndDate sea string o null (no undefined)
            subscriptionEndDate:
              typeof s.subscriptionEndDate === 'string' &&
              s.subscriptionEndDate.trim() !== ''
                ? s.subscriptionEndDate
                : Object.prototype.toString.call(s.subscriptionEndDate) ===
                    '[object Date]'
                  ? (s.subscriptionEndDate as unknown as Date).toISOString()
                  : s.subscriptionEndDate != null
                    ? String(s.subscriptionEndDate)
                    : null,
            userInscriptionDetails: s.userInscriptionDetails,
            enrollmentStatus: enrollmentStatusValue,
          };

          return obj;
        });

      setStudents(studentsFilteredByRole as Student[]);

      setAvailableCourses(data.courses);

      // ✅ 1) Columnas dinámicas desde userInscriptionDetails.*
      const allUIDKeys = new Set<string>();
      for (const s of studentsFilteredByRole) {
        const uid = (s as Student).userInscriptionDetails;
        if (uid && typeof uid === 'object') {
          Object.keys(uid).forEach((k) => allUIDKeys.add(k));
        }
      }
      const dynamicUIDColumns: Column[] = Array.from(allUIDKeys).map((key) => ({
        id: `userInscriptionDetails.${key}`,
        label: humanizeKey(String(key)),
        defaultVisible: true,
        type: 'text',
      }));

      // ✅ 2) Columnas dinámicas desde users.* (todas las keys del usuario que no estén ya en allColumns)
      const knownIds = new Set(allColumns.map((c) => c.id));
      const dynamicUserKeys = new Set<string>();

      for (const student of studentsFilteredByRole as Student[]) {
        // Recolecta claves top-level del objeto usuario
        const studentKeys = Object.keys(
          student as unknown as Record<string, unknown>
        );
        studentKeys.forEach((k) => {
          if (
            !knownIds.has(k) && // no duplicar las ya definidas
            k !== 'userInscriptionDetails' && // ya lo tratamos arriba
            k !== 'programTitles' &&
            k !== 'courseTitles' &&
            k !== 'enrolledInCourseLabel' &&
            k !== 'isNew' &&
            k !== 'isSubOnly' &&
            k !== 'enrolledInCourse'
          ) {
            dynamicUserKeys.add(k);
          }
        });
      }

      const dynamicUserColumns: Column[] = Array.from(dynamicUserKeys).map(
        (key) => ({
          id: key,
          label: humanizeKey(key),
          defaultVisible: true, // ponlo visible por defecto si quieres verlos ya
          type: 'text',
        })
      );

      // ✅ 3) Unimos ambas fuentes dinámicas
      setDynamicColumns([...dynamicUserColumns, ...dynamicUIDColumns]);
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  const handleCreateUser = async () => {
    if (
      !newUser.firstName.trim() ||
      !newUser.lastName.trim() ||
      !newUser.email.trim()
    ) {
      showNotification('Todos los campos son obligatorios.', 'error');
      return;
    }

    try {
      setCreatingUser(true);
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: newUser.firstName,
          lastName: newUser.lastName,
          email: newUser.email,
          role: newUser.role,
        }),
      });

      if (!res.ok) {
        throw new Error('No se pudo crear el usuario');
      }

      const rawData: unknown = await res.json();
      if (
        typeof rawData !== 'object' ||
        rawData === null ||
        !('user' in rawData) ||
        !('generatedPassword' in rawData)
      ) {
        throw new Error('Respuesta de la API en formato incorrecto');
      }

      const { user: safeUser, generatedPassword } =
        rawData as CreateUserResponse;
      if (
        !safeUser ||
        typeof safeUser !== 'object' ||
        !('id' in safeUser) ||
        !('username' in safeUser)
      ) {
        throw new Error('Usuario inválido en la respuesta de la API');
      }

      const username = safeUser.username;
      setUsers([
        {
          id: safeUser.id,
          firstName: newUser.firstName,
          lastName: newUser.lastName,
          email: newUser.email,
          role: newUser.role,
          status: 'activo',
          isNew: true, // 🔹 Marcar como usuario nuevo
        },
        ...users,
      ]);

      setInfoDialogTitle('Usuario Creado');
      setInfoDialogMessage(
        `Se ha creado el usuario "${username}" con la contraseña: ${generatedPassword}`
      );
      setInfoDialogOpen(true);
      void showWhatsAppModal;

      // ✅ Cerrar el modal después de crear el usuario
      setShowCreateForm(false);

      setNewUser({
        firstName: '',
        lastName: '',
        email: '',
        role: 'estudiante',
      });
      await fetchData();
    } catch {
      showNotification('Error al crear el usuario.', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const downloadSelectedAsExcel = () => {
    const selectedData = students.filter((s) =>
      selectedStudents.includes(s.id)
    );

    if (selectedData.length === 0) {
      alert('No hay estudiantes seleccionados.');
      return;
    }

    // Crea filas with las columnas visibles
    const rows = selectedData.map((student) => {
      const row: Record<string, string> = {};
      visibleColumns.forEach((colId) => {
        const value = student[colId as keyof Student];
        const safeValue = safeToString(value);
        row[allColumns.find((c) => c.id === colId)?.label ?? colId] = safeValue;
      });
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Estudiantes');

    const excelBuffer = XLSX.write(workbook, {
      type: 'array',
      bookType: 'xlsx',
    }) as ArrayBuffer;

    const blob = new Blob([excelBuffer], { type: 'application/octet-stream' });

    saveAs(blob, 'estudiantes_seleccionados.xlsx');
  };

  // REEMPLAZA getFilteredSortedStudents: ahora es useMemo para evitar recálculo en cada render

  const columnFilterOptions = useMemo(() => {
    const options: Record<string, (string | null | undefined)[]> = {};

    totalColumns.forEach((col) => {
      const values: (string | null | undefined)[] = [];
      students.forEach((student) => {
        const value =
          col.id === 'carteraStatus'
            ? getCarteraUiStatus(student.carteraStatus)
            : getValueForColumn(student, col.id);
        if (value !== null && value !== undefined) {
          let str = safeToString(value);
          // Fechas: una opción por día (el filtro compara con `includes`, así
          // que "2026-10-02" sigue encontrando "2026-10-02T05:00:00.000Z").
          if (col.type === 'date' && str) {
            const d = new Date(str);
            if (!isNaN(d.getTime())) str = d.toISOString().split('T')[0];
          }
          values.push(str);
        }
      });
      options[col.id] = values;
    });

    return options;
  }, [students, totalColumns, getCarteraUiStatus]);

  // REEMPLAZA sortedStudents: calculado como useMemo con todas sus dependencias
  // Plain derived value (not useMemo): the React Compiler could not preserve
  // manual memoization here (it's disabled for this project anyway — see
  // `reactCompiler: false` in next.config.ts), so this recomputes on every
  // render instead of carrying a memoization guarantee the compiler can't
  // verify statically.
  const sortedStudents = (() => {
    return (
      [...students]
        // Filtro por programa seleccionado
        .filter((student) =>
          selectedPrograms.length
            ? (student.programTitles ?? []).some((t) =>
                selectedPrograms.includes(String(t).trim())
              )
            : true
        )

        // Filtros por columnas dinámicas (incluye customFields) - AHORA CON MULTISELECT
        .filter((student) => {
          // Filtros de texto (columnFilters)
          const passesTextFilters = Object.entries(columnFilters ?? {}).every(
            ([key, value]) => {
              if (!value) return true;

              const studentValue = getValueForColumn(student, key);

              // ⚠️ Caso especial: carteraStatus puede ser "derivado" = "No verificado"
              if (key === 'carteraStatus') {
                const ui = getCarteraUiStatus(
                  student.carteraStatus,
                  student.id === currentUserId ? editablePagos : []
                );
                return normalizeFilterValue(ui).includes(
                  normalizeFilterValue(value)
                );
              }

              if (!studentValue) return false;

              if (key === 'subscriptionEndDate') {
                const dateStr = safeToString(studentValue);
                return new Date(dateStr).toISOString().split('T')[0] === value;
              }

              const safeStudentValue = safeToString(studentValue);
              return safeStudentValue
                .toLowerCase()
                .includes(value.toLowerCase());
            }
          );

          const passesMultiFilters = Object.entries(columnFiltersMulti).every(
            ([key, selectedValues]) => {
              if (!selectedValues || selectedValues.length === 0) return true;

              const studentValue = getValueForColumn(student, key);
              const safeStudentValue = safeToString(studentValue);

              // Si es carteraStatus, usar la lógica derivada
              if (key === 'carteraStatus') {
                const ui = getCarteraUiStatus(
                  student.carteraStatus,
                  student.id === currentUserId ? editablePagos : []
                );
                return selectedValues.some((v) =>
                  normalizeFilterValue(ui).includes(normalizeFilterValue(v))
                );
              }

              return selectedValues.some((v) =>
                normalizeFilterValue(safeStudentValue).includes(
                  normalizeFilterValue(v)
                )
              );
            }
          );

          return passesTextFilters && passesMultiFilters;
        })

        // Filtros generales (nombre, email, estado, fechas)
        // Buscador unificado: nombre, documento, correo o teléfono.
        .filter((s) => {
          if (!filters.name) return true;
          const q = normalizeFilterValue(filters.name);
          return [s.name, s.identificacionNumero, s.email, s.phone].some((v) =>
            normalizeFilterValue(v).includes(q)
          );
        })
        .filter((s) =>
          filters.email
            ? normalizeFilterValue(s.email).includes(
                normalizeFilterValue(filters.email)
              )
            : true
        )
        .filter((s) =>
          filters.subscriptionStatus
            ? s.subscriptionStatus === filters.subscriptionStatus
            : true
        )
        .filter((s) =>
          filters.enrollmentStatus
            ? (s.enrollmentStatus ?? '').trim() === filters.enrollmentStatus
            : true
        )
        .filter((s) =>
          filters.purchaseDateFrom
            ? (s.purchaseDate ? s.purchaseDate.split('T')[0] : '') >=
              filters.purchaseDateFrom
            : true
        )
        .filter((s) =>
          filters.purchaseDateTo
            ? (s.purchaseDate ? s.purchaseDate.split('T')[0] : '') <=
              filters.purchaseDateTo
            : true
        )

        // ✅ FILTROS AVANZADOS tipo Excel
        .filter((student) => {
          return Object.entries(advancedFilters).every(
            ([colId, selectedValues]) => {
              if (!selectedValues || selectedValues.length === 0) return true;

              const studentValue = getValueForColumn(student, colId);
              const safeStudentValue = safeToString(studentValue).trim();

              // Si es carteraStatus, usar la lógica derivada
              if (colId === 'carteraStatus') {
                const ui = getCarteraUiStatus(
                  student.carteraStatus,
                  student.id === currentUserId ? editablePagos : []
                );
                return selectedValues.some((v) =>
                  normalizeFilterValue(ui).includes(normalizeFilterValue(v))
                );
              }

              return selectedValues.some(
                (filterVal) =>
                  safeStudentValue.toLowerCase() === filterVal.toLowerCase() ||
                  safeStudentValue
                    .toLowerCase()
                    .includes(filterVal.toLowerCase())
              );
            }
          );
        })

        // Ordenar activos primero
        .sort((a, b) => {
          if (
            a.subscriptionStatus === 'active' &&
            b.subscriptionStatus !== 'active'
          )
            return -1;
          if (
            a.subscriptionStatus !== 'active' &&
            b.subscriptionStatus === 'active'
          )
            return 1;
          return 0;
        })
    );
  })();

  // — Hooks para infinite scroll
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  // Estudiantes a mostrar según página actual
  const displayedStudents = sortedStudents.slice(0, currentPage * limit);

  // Plain function (not useCallback): it's only used as a plain `onScroll`
  // DOM prop below, not passed to a memoized child, so referential stability
  // doesn't matter here. Its dependencies (`sortedStudents`,
  // `displayedStudents`) are themselves plain per-render values now, so a
  // manual memoization the compiler can't verify would gain nothing.
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (
      scrollTop + clientHeight >= scrollHeight - 20 &&
      !loadingMore &&
      displayedStudents.length < sortedStudents.length
    ) {
      setLoadingMore(true);
      setTimeout(() => {
        setCurrentPage((p) => p + 1);
        setLoadingMore(false);
      }, 300);
    }
  };

  const handleEnroll = async () => {
    try {
      const response = await fetch('/api/super-admin/enroll_user_program', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userIds: selectedStudents,
          courseIds: selectedCourses,
        }),
      });

      const json: unknown = await response.json();

      if (response.ok) {
        alert('Estudiantes matriculados exitosamente');
        setSelectedStudents([]);
        setSelectedCourses([]);
        setShowModal(false);
      } else {
        const errorData = errorResponseSchema.parse(json);
        alert(`Error: ${errorData.error}`);
      }
    } catch (err) {
      console.error('Error al matricular:', err);
      alert('Error inesperado al matricular estudiantes');
    }
  };

  // REEMPLAZA updateStudentField: useCallback estabiliza la referencia cuando
  // se pasa como prop a celdas de la tabla.
  const updateStudentField = useCallback(
    async (userId: string, field: string, value: string) => {
      console.log('🔧 [updateStudentField] Iniciando actualización:', {
        userId,
        field,
        value,
      });

      const student = students.find((s) => s.id === userId);
      if (!student) {
        console.error(
          '❌ [updateStudentField] Estudiante no encontrado:',
          userId
        );
        return;
      }
      const updatedStudent = { ...student };
      // Asigna directamente sobre el student (todo viene de users.*)
      if (field in updatedStudent) {
        (updatedStudent as Record<string, unknown>)[field] = value;
      }
      // Soporte edición en tabla para dinámicos
      if (field.startsWith('userInscriptionDetails.')) {
        const k = field.split('.')[1] ?? '';
        updatedStudent.userInscriptionDetails = {
          ...(updatedStudent.userInscriptionDetails ?? {}),
          [k]: value,
        };
      } else if (!(field in updatedStudent)) {
        (updatedStudent as Record<string, unknown>)[field] = value;
      }

      const nameParts = String(updatedStudent.name ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const firstNameVal = nameParts.length > 0 ? nameParts[0] : '';
      const lastNameVal =
        nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

      const payload: Record<string, unknown> = {
        userId: updatedStudent.id,
        firstName: firstNameVal,
        lastName: lastNameVal,
        email: updatedStudent.email, // siempre incluir
        role: updatedStudent.role ?? 'estudiante',
        status: updatedStudent.subscriptionStatus,
        permissions: [],

        // datos básicos
        phone: updatedStudent.phone,
        address: updatedStudent.address,
        city: updatedStudent.city,
        country: updatedStudent.country,
        birthDate: updatedStudent.birthDate,

        // plan / fechas
        planType: updatedStudent.planType,
        purchaseDate: updatedStudent.purchaseDate,
        subscriptionEndDate: updatedStudent.subscriptionEndDate
          ? new Date(updatedStudent.subscriptionEndDate)
              .toISOString()
              .split('T')[0]
          : null,

        // 🔽 AHORA los de inscripción (users.*)
        document: updatedStudent.document,
        modalidad: updatedStudent.modalidad,
        inscripcionValor: updatedStudent.inscripcionValor,
        paymentMethod: updatedStudent.paymentMethod,
        cuota1Fecha: updatedStudent.cuota1Fecha,
        cuota1Metodo: updatedStudent.cuota1Metodo,
        cuota1Valor: updatedStudent.cuota1Valor,
        valorPrograma: updatedStudent.valorPrograma,

        identificacionTipo: updatedStudent.identificacionTipo,
        identificacionNumero: updatedStudent.identificacionNumero,
        nivelEducacion: updatedStudent.nivelEducacion,
        tieneAcudiente: updatedStudent.tieneAcudiente,
        acudienteNombre: updatedStudent.acudienteNombre,
        acudienteContacto: updatedStudent.acudienteContacto,
        acudienteEmail: updatedStudent.acudienteEmail,

        programa: updatedStudent.programa,
        fechaInicio: updatedStudent.fechaInicio,
        comercial: updatedStudent.comercial,
        sede: updatedStudent.sede,
        horario: updatedStudent.horario,
        grupos: updatedStudent.grupos,
        numeroCuotas: updatedStudent.numeroCuotas,
        pagoInscripcion: updatedStudent.pagoInscripcion,
        pagoCuota1: updatedStudent.pagoCuota1,

        idDocKey: updatedStudent.idDocKey,
        utilityBillKey: updatedStudent.utilityBillKey,
        diplomaKey: updatedStudent.diplomaKey,
        pagareKey: updatedStudent.pagareKey,

        enrollmentStatus:
          field === 'enrollmentStatus'
            ? value
            : updatedStudent.enrollmentStatus,
      };
      // Inyectar dinámicos en el payload

      // Mantén la lógica de programTitle / courseTitle tal cual
      if (field === 'programTitle') {
        const prog = programs.find((p) => p.title === value);
        if (prog) payload.programId = Number(prog.id);
      }
      if (field === 'courseTitle') {
        const curso = availableCourses.find((c) => c.title === value);
        if (curso) payload.courseId = Number(curso.id);
      }

      console.log(
        '📤 [updateStudentField] Payload completo:',
        JSON.stringify(payload, null, 2)
      );
      console.log('📧 [updateStudentField] Email en payload:', payload.email);

      if (field === 'programTitle') {
        const prog = programs.find((p) => p.title === value);
        if (prog) {
          payload.programId = Number(prog.id);
          console.log('🎓 [updateStudentField] Programa encontrado:', prog.id);
        }
      }

      if (field === 'courseTitle') {
        const curso = availableCourses.find((c) => c.title === value);
        if (curso) {
          payload.courseId = Number(curso.id);
          console.log('📚 [updateStudentField] Curso encontrado:', curso.id);
        }
      }

      console.log('🚀 [updateStudentField] Enviando request a API...');
      const res = await fetch('/api/super-admin/udateUser/updateUserDinamic', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      console.log('📡 [updateStudentField] Response status:', res.status);

      if (!res.ok) {
        const data: unknown = await res.json();
        const errorData = errorResponseSchema.parse(data);
        console.error(
          '❌ [updateStudentField] Error del servidor:',
          errorData.error
        );
        alert(`❌ Error al guardar: ${errorData.error}`);
      } else {
        console.log('✅ [updateStudentField] Actualización exitosa');
        setStudents((prev) =>
          prev.map((s) => (s.id === userId ? updatedStudent : s))
        );
        setSuccessMessage(`✅ Campo "${field}" guardado correctamente`);
        setTimeout(() => setSuccessMessage(''), 3000);
      }
    },
    [students, programs, availableCourses, setStudents, setSuccessMessage]
  );

  // `userIds` por defecto: los seleccionados (edición masiva). La fila nueva
  // lo usa con el id del usuario recién creado.
  const updateStudentsMassiveField = async (
    fields: Record<string, string>,
    userIds: string[] = selectedStudents
  ) => {
    const payload: {
      userIds: string[];
      fields: Record<string, unknown>;
    } = {
      userIds,
      fields: {},
    };

    for (const [field, value] of Object.entries(fields)) {
      if (!value) continue;

      if (field === 'programTitle') {
        const prog = programs.find((p) => p.title === value);
        if (prog) {
          payload.fields.programId = Number(prog.id);
        } else {
          payload.fields[field] = value;
        }
      } else if (field === 'courseTitle') {
        const curso = availableCourses.find((c) => c.title === value);
        if (curso) {
          payload.fields.courseId = Number(curso.id);
        } else {
          payload.fields[field] = value;
        }
      } else {
        payload.fields[field] = value;
      }
    }

    const res = await fetch('/api/super-admin/udateUser/updateMassive', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const data: unknown = await res.json();
      const errorData = errorResponseSchema.parse(data);
      throw new Error(errorData.error);
    }

    // ✅ Recarga datos FRESCOS desde el servidor después del éxito
    // Esto trae el courseTitle actualizado del backend
    await fetchData();

    // 🎉 Retorna el número de usuarios actualizados para mostrar en el mensaje
    return userIds.length;
  };

  // ── Fila nueva (botón "Fila"): un usuario nuevo editable en la tabla ──
  const [filaNueva, setFilaNueva] = useState<Record<string, string> | null>(
    null
  );
  const [guardandoFila, setGuardandoFila] = useState(false);
  // Columnas calculadas (no se escriben a mano en la fila nueva).
  const COLS_NO_EDITABLES = new Set([
    'enrolledInCourseLabel',
    'nivelNombre',
    'carteraStatus',
  ]);

  const guardarFilaNueva = async () => {
    if (!filaNueva || guardandoFila) return;
    const nombre = (filaNueva.name ?? '').trim();
    const email = (filaNueva.email ?? '').trim();
    // showNotification no se pinta en esta página: se usa el InfoDialog.
    const avisar = (msg: string) => {
      setInfoDialogTitle('Fila nueva');
      setInfoDialogMessage(msg);
      setInfoDialogOpen(true);
    };
    if (!nombre || !email) {
      avisar('Escribe al menos el nombre y el correo.');
      return;
    }
    const [firstName = '', ...apellidos] = nombre.split(/\s+/);
    setGuardandoFila(true);
    try {
      // 1) Crea el usuario (Clerk + BD), igual que "Crear Usuario".
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName: apellidos.join(' '),
          email,
          role: 'estudiante',
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        user?: { id?: string; username?: string };
        generatedPassword?: string;
        error?: string;
      } | null;
      const nuevoId = data?.user?.id;
      if (!res.ok || !nuevoId) {
        throw new Error(data?.error ?? 'No se pudo crear el usuario');
      }

      // 2) El resto de campos llenados en la fila, en una sola actualización.
      const extra = Object.fromEntries(
        Object.entries(filaNueva).filter(
          ([k, v]) => k !== 'name' && k !== 'email' && v.trim() !== ''
        )
      );
      if (Object.keys(extra).length > 0) {
        await updateStudentsMassiveField(extra, [nuevoId]);
      } else {
        await fetchData();
      }

      setFilaNueva(null);
      setInfoDialogTitle('Usuario Creado');
      setInfoDialogMessage(
        `Se ha creado el usuario "${data?.user?.username ?? email}" con la contraseña: ${data?.generatedPassword ?? ''}`
      );
      setInfoDialogOpen(true);
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo crear el usuario');
    } finally {
      setGuardandoFila(false);
    }
  };

  const headerRef = useRef<HTMLDivElement>(null);

  const selectedStudentIds = useMemo(
    () => new Set(selectedStudents),
    [selectedStudents]
  );

  const massiveEditSelectedStudents = useMemo(
    () => students.filter((student) => selectedStudentIds.has(student.id)),
    [selectedStudentIds, students]
  );

  const massiveEditSelectedColumns = useMemo(
    () =>
      selectedMassiveFields
        .map((fieldId) =>
          massiveEditableColumns.find((column) => column.id === fieldId)
        )
        .filter((column): column is Column => Boolean(column)),
    [massiveEditableColumns, selectedMassiveFields]
  );

  const massiveConfiguredFieldsCount = useMemo(
    () =>
      selectedMassiveFields.filter((fieldId) =>
        Boolean(massiveEditFields[fieldId]?.trim())
      ).length,
    [massiveEditFields, selectedMassiveFields]
  );

  const handleMassiveFieldToggle = (fieldId: string) => {
    setSelectedMassiveFields((prev) =>
      prev.includes(fieldId)
        ? prev.filter((currentFieldId) => currentFieldId !== fieldId)
        : [...prev, fieldId]
    );
  };

  const handleMassiveFieldValueChange = (fieldId: string, value: string) => {
    setMassiveEditFields((prev) => ({
      ...prev,
      [fieldId]: value,
    }));
  };

  useEffect(() => {
    const validFieldIds = new Set(
      massiveEditableColumns.map((column) => column.id)
    );

    setSelectedMassiveFields((prev) =>
      prev.filter((fieldId) => validFieldIds.has(fieldId))
    );
  }, [massiveEditableColumns]);

  const getMassiveFieldTypeLabel = (type: ColumnType) => {
    switch (type) {
      case 'date': {
        return 'Fecha';
      }
      case 'select': {
        return 'Lista';
      }
      default: {
        return 'Texto';
      }
    }
  };

  const getMassiveFieldHelpText = (column: Column) => {
    if (column.id === 'programTitle') {
      return 'Busca y selecciona el programa que se aplicará a todos.';
    }

    if (column.id === 'courseTitle') {
      return 'El buscador está optimizado para recorrer listas largas de cursos.';
    }

    if (column.type === 'select') {
      return 'Escribe para filtrar opciones y seleccionar más rápido.';
    }

    if (column.type === 'date') {
      return 'La misma fecha se aplicará a todos los estudiantes seleccionados.';
    }

    return 'Este valor se replicará en bloque para todos los seleccionados.';
  };

  const renderMassiveEditInput = (column: Column) => {
    const currentValue = massiveEditFields[column.id] ?? '';
    const commonInputClassName = `
      w-full rounded-xl border border-gray-700 bg-gray-950/80 px-4 py-3
      text-sm text-white placeholder:text-gray-500
      focus:border-blue-500 focus:ring-2 focus:ring-blue-500/40
      focus:outline-none
    `;

    if (column.type === 'select' && column.options) {
      const lowerLabel = column.label.toLowerCase();
      const selectOptions =
        column.id === 'carteraStatus'
          ? column.options.filter((option) => option !== 'No verificado')
          : column.options;

      return (
        <SearchableSelectField
          value={currentValue}
          options={selectOptions}
          onChange={(value) => handleMassiveFieldValueChange(column.id, value)}
          placeholder={
            column.id === 'programTitle'
              ? 'Buscar y seleccionar programa'
              : column.id === 'courseTitle'
                ? 'Buscar y seleccionar curso'
                : `Selecciona ${lowerLabel}`
          }
          searchPlaceholder={
            column.id === 'programTitle'
              ? 'Escribe para filtrar programas...'
              : column.id === 'courseTitle'
                ? 'Escribe para filtrar cursos...'
                : `Buscar ${lowerLabel}...`
          }
          emptyMessage={`No se encontraron opciones para ${lowerLabel}`}
        />
      );
    }

    if (column.type === 'date') {
      return (
        <CampoFechaLarga
          valor={currentValue}
          placeholder={`Selecciona ${column.label.toLowerCase()}`}
          onCambio={(v) => handleMassiveFieldValueChange(column.id, v)}
          className={commonInputClassName}
        />
      );
    }

    return (
      <input
        type="text"
        value={currentValue}
        placeholder={`Ingresa ${column.label.toLowerCase()}`}
        className={commonInputClassName}
        onChange={(e) =>
          handleMassiveFieldValueChange(column.id, e.target.value)
        }
      />
    );
  };

  const handleMassiveEditSave = () => {
    if (isSavingMassiveEdit) return;

    setIsSavingMassiveEdit(true);
    updateStudentsMassiveField(massiveEditFields)
      .then((count) => {
        setShowMassiveEditModal(false);
        setMassiveEditFields({});
        setSelectedMassiveFields([]);
        setSuccessMessage(`✅ Cambios aplicados a ${count} usuarios`);
        setTimeout(() => setSuccessMessage(''), 3000);
      })
      .catch((err) => {
        console.error('❌ Error masivo:', err);
        alert(
          `❌ ${err instanceof Error ? err.message : 'Error al actualizar masivamente'}`
        );
      })
      .finally(() => {
        setIsSavingMassiveEdit(false);
      });
  };

  return (
    <>
      {embebido && (
        <style>{`
          html.cartera-embed, html.cartera-embed body {
            background: transparent !important;
            overflow: hidden !important;
          }
          html.cartera-embed body * { visibility: hidden; }
          html.cartera-embed .cartera-embed-visible,
          html.cartera-embed .cartera-embed-visible * { visibility: visible; }
          html.cartera-embed .showCarteraModal {
            background: transparent !important;
          }
        `}</style>
      )}

      {/* Este InfoDialog SÍ quedará “montado” y React lo mostrará cuando isOpen===true */}
      <div className="cartera-embed-visible">
        <InfoDialog
          isOpen={infoDialogOpen}
          title={infoDialogTitle}
          message={infoDialogMessage}
          onClose={() => setInfoDialogOpen(false)}
        />
      </div>

      {/* ✅ Toast de mensaje de éxito */}
      {successMessage && (
        <div
          className="
            cartera-embed-visible fixed right-6 bottom-6 z-50 rounded-lg
            bg-green-600 px-6 py-3 text-white shadow-lg animate-in fade-in
          "
        >
          {successMessage}
        </div>
      )}

      <div
        className="
          -mt-[44px] flex h-dvh w-full flex-col gap-1.5 overflow-hidden
          bg-[#01152d] px-[22px] py-2 text-white print:hidden
        "
      >
        <div ref={headerRef} className="flex flex-col gap-2">
          {/* Título + métricas */}
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            Gestión de Builders
            <ChevronDown className="size-4 text-white/50" />
          </h1>

          {/* Botones de acción */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  label: 'Crear Usuario',
                  icon: <UserPlus className="size-4" />,
                  tono: 'border-[#1d283a]/60 bg-[#061c37]/70 text-white hover:border-[#22C4D3]/50 hover:text-[#22C4D3]',
                  onClick: () => setShowCreateForm(true),
                },
                {
                  label: 'Correo',
                  icon: <Mail className="size-4" />,
                  tono: 'border-[#1d283a]/60 bg-[#061c37]/70 text-white hover:border-[#22C4D3]/50 hover:text-[#22C4D3]',
                  onClick: () => {
                    setSendWhatsapp(false);
                    setShowPhoneModal(true);
                  },
                },
                {
                  label: 'WhatsApp',
                  icon: <MessageCircle className="size-4" />,
                  tono: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25',
                  onClick: () => {
                    setSendWhatsapp(true);
                    setShowPhoneModal(true);
                  },
                },
                {
                  label: 'Editar Masivamente',
                  icon: <Pencil className="size-4" />,
                  tono: 'border-amber-500/50 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20',
                  onClick: () => setShowMassiveEditModal(true),
                  disabled: selectedStudents.length === 0,
                },
                {
                  label: 'Matricular a Curso',
                  icon: <GraduationCap className="size-4" />,
                  tono: 'border-blue-500/50 bg-blue-500/15 text-blue-400 hover:bg-blue-500/25',
                  onClick: () => {
                    setSelectedCourses([]);
                    setShowModal(true);
                  },
                  disabled: selectedStudents.length === 0,
                },
              ] as {
                label: string;
                icon: React.ReactNode;
                tono: string;
                onClick: () => void;
                disabled?: boolean;
              }[]
            ).map(({ label, icon, tono, onClick, disabled }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                disabled={disabled}
                className={`
                  inline-flex h-7 items-center justify-center gap-1
                  rounded-full border px-2 text-[10px] font-medium
                  transition-colors disabled:cursor-not-allowed
                  disabled:opacity-40 [&_svg]:size-3
                  ${tono}
                `}
              >
                {icon}
                {label}
              </button>
            ))}

            {/* Botón columnas */}
            <button
              onClick={() => setShowColumnSelector((v) => !v)}
              className="
                inline-flex h-7 items-center justify-center gap-1 rounded-full border
                border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px]
                font-medium text-white transition-all duration-150
                hover:bg-white/10
                [&_svg]:size-3
              "
            >
              <Columns3 className="size-4" />
              <span>Columnas</span>
              {visibleColumns.length < totalColumns.length && (
                <span
                  className="
                    rounded-md bg-[#22C4D3]/15 px-1 py-px text-[9px]
                    font-bold text-[#22C4D3]
                  "
                >
                  {totalColumns.length - visibleColumns.length} ocultas
                </span>
              )}
            </button>

            <button
              onClick={downloadSelectedAsExcel}
              className="
                inline-flex h-7 items-center justify-center gap-1 rounded-full border
                border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px]
                font-medium text-white transition-all duration-150
                hover:bg-white/10
                [&_svg]:size-3
              "
            >
              <Download className="size-4" />
              Exportar
            </button>
            <button
              type="button"
              onClick={() => setShowCommentsModal(true)}
              disabled={selectedStudents.length !== 1}
              title={
                selectedStudents.length !== 1
                  ? 'Selecciona una persona para ver sus comentarios'
                  : 'Ver comentarios de la persona seleccionada'
              }
              className="
                inline-flex h-7 items-center justify-center gap-1 rounded-full
                border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px]
                font-medium text-white transition-colors
                hover:border-[#22C4D3]/50 hover:text-[#22C4D3]
                disabled:cursor-not-allowed disabled:text-white/35
                disabled:hover:border-[#1d283a]/60 disabled:hover:text-white/35
                [&_svg]:size-3
              "
            >
              <MessageSquare className="size-4" />
              Comentarios
            </button>
          </div>
          {/* TABS DE ESTADO DE INSCRIPCIÓN */}
          <div className="flex [scrollbar-width:none] gap-1.5 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
            {[
              { key: '', label: 'Todos', color: 'sky' },
              ...enrollmentStatusOptions
                .filter(
                  (s) =>
                    ![
                      'Activo',
                      'Inactivo',
                      'Pendiente',
                      'Suspendido',
                      'Cancelado',
                    ].includes(s)
                )
                .map((s) => ({ key: s, label: s, color: 'slate' as const })),
            ].map(({ key, label, color }) => {
              const isActive = filters.enrollmentStatus === key;
              const tonos: Record<string, { chip: string; num: string }> = {
                sky: {
                  chip: 'border-emerald-500/70 bg-emerald-500/15 font-semibold text-emerald-400',
                  num: 'bg-emerald-500/20',
                },
                emerald: {
                  chip: 'border-emerald-500/70 bg-emerald-500/15 font-semibold text-emerald-400',
                  num: 'bg-emerald-500/20',
                },
                red: {
                  chip: 'border-red-500/70 bg-red-500/15 font-semibold text-red-400',
                  num: 'bg-red-500/20',
                },
                amber: {
                  chip: 'border-amber-500/70 bg-amber-500/15 font-semibold text-amber-400',
                  num: 'bg-amber-500/20',
                },
                slate: {
                  chip: 'border-[#22C4D3]/70 bg-[#22C4D3]/15 font-semibold text-[#22C4D3]',
                  num: 'bg-[#22C4D3]/20',
                },
              };
              const tono = tonos[color] ?? tonos.slate!;
              const count =
                key === ''
                  ? sortedStudents.length
                  : (enrollmentStatusCounts[key] ?? 0);
              return (
                <Fragment key={key}>
                  <button
                    onClick={() =>
                      setFilters({ ...filters, enrollmentStatus: key })
                    }
                    className={`
                  inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5
                  text-[10px] whitespace-nowrap transition-all
                  ${
                    isActive
                      ? tono.chip
                      : `
                        border-[#1d283a]/60 bg-[#061c37]/50 text-slate-400
                        hover:border-white/30 hover:text-white
                      `
                  }
                `}
                  >
                    {label}
                    <span
                      className={`
                    rounded-md px-1 py-px text-[9px] font-semibold tabular-nums
                    ${isActive ? tono.num : 'bg-white/5 text-slate-400'}
                  `}
                    >
                      {count}
                    </span>
                  </button>
                  {key === '' &&
                    [
                      {
                        label: 'Activos',
                        value: students.filter(
                          (s) => s.subscriptionStatus === 'active'
                        ).length,
                      },
                      {
                        label: 'En cartera',
                        value: students.filter(
                          (s) => s.carteraStatus === 'inactivo'
                        ).length,
                      },
                    ].map((m) => (
                      <span
                        key={m.label}
                        className="
                        inline-flex h-8 items-center gap-1.5 rounded-full border
                        border-[#1d283a]/60 bg-[#061c37]/50 px-2 text-[11px] whitespace-nowrap text-slate-400
                      "
                      >
                        {m.label}
                        <span
                          className="
                          rounded-md bg-white/5 px-1 py-px text-[9px]
                          font-semibold text-slate-400 tabular-nums
                        "
                        >
                          {m.value}
                        </span>
                      </span>
                    ))}
                </Fragment>
              );
            })}
          </div>
        </div>

        {/* Slide-over selector de columnas */}
        {showColumnSelector && (
          <>
            {/* Overlay */}
            <div
              className="fixed inset-0 z-40 bg-black/50"
              onClick={() => setShowColumnSelector(false)}
            />
            {/* Panel */}
            <div
              className="
                fixed top-0 right-0 z-50 flex h-full w-80 flex-col border-l
                border-white/10 bg-gray-950 shadow-2xl
              "
            >
              {/* Header del panel */}
              <div
                className="
                  flex items-center justify-between border-b border-white/10
                  px-5 py-4
                "
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    Columnas visibles
                  </p>
                  <p className="text-xs text-gray-500">
                    {visibleColumns.length} de {totalColumns.length}{' '}
                    seleccionadas
                  </p>
                </div>
                <button
                  onClick={() => setShowColumnSelector(false)}
                  className="
                    rounded-lg p-1.5 text-gray-500
                    hover:bg-white/10 hover:text-white
                  "
                >
                  ✕
                </button>
              </div>

              {/* Acciones rápidas */}
              <div className="flex gap-2 border-b border-white/10 px-5 py-3">
                <button
                  onClick={() =>
                    setVisibleColumns(totalColumns.map((c) => c.id))
                  }
                  className="
                    flex-1 rounded-lg border border-white/10 bg-white/5 py-1.5
                    text-xs text-gray-300
                    hover:bg-white/10
                  "
                >
                  Mostrar todas
                </button>
                <button
                  onClick={() =>
                    setVisibleColumns(
                      totalColumns
                        .filter((c) => c.defaultVisible)
                        .map((c) => c.id)
                    )
                  }
                  className="
                    flex-1 rounded-lg border border-white/10 bg-white/5 py-1.5
                    text-xs text-gray-300
                    hover:bg-white/10
                  "
                >
                  Por defecto
                </button>
              </div>

              {/* Lista de columnas */}
              <div className="flex-1 overflow-y-auto px-5 py-3">
                <div className="space-y-1">
                  {totalColumns.map((col) => {
                    const checked = visibleColumns.includes(col.id);
                    const toggle = () =>
                      setVisibleColumns((prev) =>
                        prev.includes(col.id)
                          ? prev.filter((id) => id !== col.id)
                          : [...prev, col.id]
                      );
                    return (
                      <div
                        key={col.id}
                        onClick={toggle}
                        className="
                          flex cursor-pointer items-center justify-between
                          rounded-lg px-3 py-2.5 transition
                          hover:bg-white/5
                        "
                      >
                        <span className="text-sm text-gray-300">
                          {col.label}
                        </span>
                        {/* Toggle iOS style */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle();
                          }}
                          className={`
                            relative inline-flex h-5 w-9 shrink-0 cursor-pointer
                            items-center rounded-full border-2
                            border-transparent transition-colors duration-200
                            ${checked ? 'bg-blue-500' : 'bg-gray-700'}
                          `}
                        >
                          <span
                            className={`
                              pointer-events-none inline-block size-4
                              rounded-full bg-white shadow transition-transform
                              duration-200
                              ${checked ? 'translate-x-4' : 'translate-x-0'}
                            `}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer */}
              <div className="border-t border-white/10 px-5 py-4">
                <button
                  onClick={() => setShowColumnSelector(false)}
                  className="
                    w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold
                    text-white transition
                    hover:bg-blue-500
                  "
                >
                  Listo
                </button>
              </div>
            </div>
          </>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nombre, documento, correo…"
              value={filters.name}
              onChange={(e) => setFilters({ ...filters, name: e.target.value })}
              className="h-9 w-full rounded-full border border-[#1d283a]/60 bg-[#061c37]/70 pr-2.5 pl-8 text-[12px] text-white placeholder:text-slate-400 focus:border-[#22C4D3]/60 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setFilaNueva((f) => f ?? {});
              document
                .querySelector('table.table-auto')
                ?.parentElement?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px] font-medium hover:bg-white/10"
          >
            <Plus className="size-4" /> Fila
          </button>
          <button
            type="button"
            onClick={() => {
              const selected = students.filter((student) =>
                selectedStudents.includes(student.id)
              );
              const rows = [
                'Nombre\tCorreo',
                ...selected.map(
                  (student) => `${student.name}\t${student.email}`
                ),
              ];
              void navigator.clipboard.writeText(rows.join('\n'));
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px] font-medium hover:bg-white/10"
          >
            <Copy className="size-4" /> Copiar
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard
                .readText()
                .then((text) => {
                  const firstRow = text
                    .split(/\r?\n/)
                    .find(
                      (row) => row.trim() && !/^nombre\s+correo$/i.test(row)
                    );
                  if (!firstRow) return;
                  const [name = '', email = ''] = firstRow.split('\t');
                  const [firstName = '', ...lastNames] = name
                    .trim()
                    .split(/\s+/);
                  if (!firstName || !email) return;
                  setNewUser({
                    firstName,
                    lastName: lastNames.join(' '),
                    email: email.trim(),
                    role: 'estudiante',
                  });
                  setShowCreateForm(true);
                })
                .catch(() => undefined);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px] font-medium hover:bg-white/10"
          >
            <ClipboardPaste className="size-4" /> Pegar
          </button>
          <button
            type="button"
            onClick={() => setShowAddColumnModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[10px] font-medium hover:bg-white/10"
          >
            <Columns3 className="size-4" /> Agregar columna
          </button>
          <button
            type="button"
            onClick={() => setMostrarFiltrosCol((visible) => !visible)}
            title="Filtros por columna"
            aria-label="Filtros por columna"
            className={`inline-flex size-9 items-center justify-center rounded-full border ${
              mostrarFiltrosCol
                ? 'border-[#22C4D3]/60 bg-[#22C4D3]/15 text-[#22C4D3]'
                : 'border-[#1d283a]/60 bg-[#061c37]/70 text-white/70 hover:bg-white/10'
            }`}
          >
            <SlidersHorizontal className="size-4" />
          </button>
        </div>

        {/* Más filtros (botón "Filtros") */}
        {mostrarFiltrosCol && (
          <div className="flex flex-wrap items-start gap-2">
            <select
              value={filters.subscriptionStatus}
              onChange={(e) =>
                setFilters({ ...filters, subscriptionStatus: e.target.value })
              }
              className="h-7 w-44 rounded-md border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[11px] text-white placeholder:text-slate-400 focus:border-[#22C4D3]/60 focus:outline-none [&>option]:bg-[#061c37]"
            >
              <option value="">Estado Suscripción</option>
              <option value="active">Activa</option>
              <option value="inactive">Inactiva</option>
            </select>

            <CampoFechaLarga
              valor={filters.purchaseDateFrom}
              placeholder="Compra desde"
              onCambio={(v) => setFilters({ ...filters, purchaseDateFrom: v })}
              className="h-7 !w-44 rounded-md border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[11px] text-white placeholder:text-slate-400 focus:border-[#22C4D3]/60 focus:outline-none"
            />

            <CampoFechaLarga
              valor={filters.purchaseDateTo}
              placeholder="Compra hasta"
              onCambio={(v) => setFilters({ ...filters, purchaseDateTo: v })}
              className="h-7 !w-44 rounded-md border border-[#1d283a]/60 bg-[#061c37]/70 px-2.5 text-[11px] text-white placeholder:text-slate-400 focus:border-[#22C4D3]/60 focus:outline-none"
            />

            {/* Filtro: Programas (multiselect con búsqueda y chips) */}
            <div ref={programRef} className="relative w-60">
              {/* “Input” con chips + búsqueda */}
              <div
                onClick={() => setProgramOpen(true)}
                className="
                  flex min-h-7 w-full cursor-text flex-wrap items-center
                  gap-1 rounded-md border border-[#1d283a]/60 bg-[#061c37]/70 px-2 py-1
                  text-[11px]
                  focus-within:border-[#22C4D3]/60
                "
              >
                {selectedPrograms.length === 0 && (
                  <span className="px-1 text-sm text-white/35">Programas…</span>
                )}

                {/* Chips seleccionados (reducidos / truncados) */}
                {selectedPrograms.map((p) => (
                  <span
                    key={p}
                    className="
                      group inline-flex max-w-[160px] items-center gap-1 truncate
                      rounded-full bg-[#22C4D3]/15 px-2 py-0.5 text-xs
                      text-[#22C4D3]
                    "
                    title={p}
                  >
                    <span className="truncate">{p}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeProgram(p);
                      }}
                      className="
                        opacity-80 transition
                        group-hover:opacity-100
                      "
                      aria-label={`Quitar ${p}`}
                    >
                      ×
                    </button>
                  </span>
                ))}

                {/* Input de búsqueda dentro del “input” */}
                <input
                  type="text"
                  value={programQuery}
                  onChange={(e) => setProgramQuery(e.target.value)}
                  onFocus={() => setProgramOpen(true)}
                  placeholder={selectedPrograms.length ? '' : ''}
                  className="
                    min-w-[80px] flex-1 bg-transparent text-sm text-white
                    outline-none
                    placeholder:text-gray-500
                  "
                />
              </div>

              {/* Dropdown de opciones */}
              {programOpen && (
                <div
                  className="
                    absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-xl
                    border border-white/10 bg-[#0b1a2f] shadow-xl
                  "
                >
                  {filteredProgramOptions.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-gray-400">
                      Sin resultados
                    </div>
                  ) : (
                    filteredProgramOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          toggleProgram(opt);
                          setProgramQuery('');
                        }}
                        className="
                          flex w-full items-center justify-between px-3 py-2
                          text-left text-sm
                          hover:bg-white/5
                        "
                      >
                        <span>{opt}</span>
                        {selectedPrograms.includes(opt) && <span>✓</span>}
                      </button>
                    ))
                  )}
                </div>
              )}

              {selectedPrograms.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedPrograms([])}
                  className="
                    mt-1 rounded-full bg-white/10 px-2.5 py-0.5 text-xs
                    text-white/70
                    hover:bg-white/15
                  "
                >
                  Limpiar selección
                </button>
              )}
            </div>

            {/* Botón para limpiar todos los filtros */}
            {(filters.name ||
              filters.email ||
              filters.subscriptionStatus ||
              filters.enrollmentStatus ||
              filters.purchaseDateFrom ||
              filters.purchaseDateTo ||
              selectedPrograms.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setFilters({
                    name: '',
                    email: '',
                    subscriptionStatus: '',
                    enrollmentStatus: '',
                    purchaseDateFrom: '',
                    purchaseDateTo: '',
                  });
                  setSelectedPrograms([]);
                }}
                className="
                  inline-flex h-7 items-center justify-center gap-1
                  rounded-md border border-red-500/40 bg-red-500/10 px-2.5 text-[11px]
                  font-medium text-red-300
                  hover:bg-red-500/20
                "
                title="Limpiar todos los filtros"
              >
                <X className="size-4" /> Limpiar filtros
              </button>
            )}
          </div>
        )}

        {/* La página ocupa exactamente la pantalla (sin scroll propio) y la
            tabla llena el alto que queda: sus barras de scroll horizontal y
            vertical siempre están a la vista. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            className="
              modern-scrollbar min-h-0 w-full max-w-full flex-1 overflow-auto
              border border-[#1d283a]/60 bg-[#061c37]/40
            "
            onScroll={handleScroll}
          >
            <table className="w-full min-w-max table-auto border-collapse">
              {/* Cabecera fija */}
              <thead className="sticky top-0 z-10 bg-[#061c37]">
                <tr
                  className="
                    bg-[#061c37] text-[11px]
                    font-semibold tracking-wide text-slate-400 uppercase
                  "
                >
                  <th className="w-8 border-r border-b border-[#1d283a]/60 px-2 py-1">
                    <input
                      type="checkbox"
                      checked={
                        displayedStudents.length > 0 &&
                        displayedStudents.every((s) =>
                          selectedStudents.includes(s.id)
                        )
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          // ✨ Abrir modal para elegir "visibles" o "todos"
                          setBulkSelectOpen(true);
                        } else {
                          // ✅ Mantiene el comportamiento actual: deselecciona SOLO lo visible
                          setSelectedStudents((prev) =>
                            prev.filter(
                              (id) =>
                                !displayedStudents.some((s) => s.id === id)
                            )
                          );
                        }
                      }}
                      className="size-4 rounded-[3px] border-slate-400/60 accent-slate-400"
                    />
                  </th>
                  {totalColumns
                    .filter((col) => visibleColumns.includes(col.id))
                    .map((col) => (
                      <th
                        key={col.id}
                        className="group/th border-r border-b border-[#1d283a]/60 px-3 py-1 text-left font-semibold"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate">{col.label}</span>
                            <button
                              onClick={(e) => {
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                setAdvancedFilterMenuPos({
                                  top: rect.bottom + 4,
                                  left: rect.left,
                                  width: rect.width,
                                });
                                setAdvancedFilterOpen(col.id);
                              }}
                              className={`
                                inline-flex items-center justify-center rounded
                                px-1.5 py-0.5 text-xs transition
                                ${
                                  (advancedFilters[col.id]?.length ?? 0) > 0
                                    ? `
                                      bg-[#22C4D3]/20 text-[#22C4D3]
                                      hover:bg-[#22C4D3]/30
                                    `
                                    : `
                                      text-white/40 opacity-0
                                      group-hover/th:opacity-100
                                      hover:bg-white/10
                                    `
                                }
                              `}
                              title="Filtro avanzado"
                            >
                              <ChevronDown className="size-3.5" />
                              {(advancedFilters[col.id]?.length ?? 0) > 0 && (
                                <span className="ml-0.5 text-xs font-semibold">
                                  {advancedFilters[col.id]?.length}
                                </span>
                              )}
                            </button>
                          </div>
                          {mostrarFiltrosCol &&
                            (col.type === 'select' ? (
                              <div className="relative">
                                {/* Input que muestra chips seleccionados */}
                                <div
                                  onClick={(e) => {
                                    const elem = document.getElementById(
                                      `multi-${col.id}`
                                    );
                                    if (!elem) return;

                                    const isHidden =
                                      elem.classList.contains('hidden');

                                    // Cerrar todos los demás dropdowns
                                    document
                                      .querySelectorAll('[id^="multi-"]')
                                      .forEach((el) => {
                                        if (el.id !== `multi-${col.id}`)
                                          el.classList.add('hidden');
                                      });

                                    if (isHidden) {
                                      // Posicionar el dropdown justo debajo del input
                                      const rect =
                                        e.currentTarget.getBoundingClientRect();
                                      elem.style.top = `${rect.bottom + 4}px`;
                                      elem.style.left = `${rect.left}px`;
                                      elem.style.width = `${rect.width}px`;
                                      elem.classList.remove('hidden');
                                    } else {
                                      elem.classList.add('hidden');
                                    }
                                  }}
                                  className="
                                  flex min-h-[30px] w-full cursor-pointer
                                  flex-wrap items-center gap-1 rounded-lg
                                  bg-white/5 px-2 py-1 text-xs tracking-normal
                                  normal-case
                                "
                                >
                                  {(columnFiltersMulti[col.id] || []).length ===
                                    0 && (
                                    <span className="text-gray-400">Todos</span>
                                  )}
                                  {(columnFiltersMulti[col.id] || []).map(
                                    (val) => (
                                      <span
                                        key={val}
                                        className="
                                        inline-flex items-center gap-1 rounded
                                        bg-blue-600 px-2 py-0.5 text-xs
                                      "
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setColumnFiltersMulti((prev) => ({
                                            ...prev,
                                            [col.id]: (
                                              prev[col.id] || []
                                            ).filter((v) => v !== val),
                                          }));
                                        }}
                                      >
                                        {val}
                                        <span className="cursor-pointer">
                                          ×
                                        </span>
                                      </span>
                                    )
                                  )}
                                </div>

                                {/* Dropdown de opciones - AHORA CON POSITION FIXED */}
                                <div
                                  id={`multi-${col.id}`}
                                  className="
                                  fixed z-[60] hidden max-h-64 overflow-auto
                                  rounded border border-gray-600 bg-gray-800
                                  shadow-2xl
                                "
                                  style={{ minWidth: '200px' }}
                                >
                                  {col.options?.map((opt) => {
                                    const isSelected = (
                                      columnFiltersMulti[col.id] || []
                                    ).includes(opt);
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => {
                                          setColumnFiltersMulti((prev) => {
                                            const current = prev[col.id] || [];
                                            return {
                                              ...prev,
                                              [col.id]: isSelected
                                                ? current.filter(
                                                    (v) => v !== opt
                                                  )
                                                : [...current, opt],
                                            };
                                          });
                                        }}
                                        className="
                                        flex w-full items-center justify-between
                                        px-3 py-2 text-left text-xs
                                        hover:bg-gray-700
                                        sm:text-sm
                                      "
                                      >
                                        <span>{opt}</span>
                                        {isSelected && <span>✓</span>}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : col.type === 'date' ? (
                              <CampoFechaLarga
                                valor={columnFilters[col.id] || ''}
                                placeholder={`Filtrar ${col.label.toLowerCase()}…`}
                                onCambio={(v) =>
                                  setColumnFilters((prev) => ({
                                    ...prev,
                                    [col.id]: v,
                                  }))
                                }
                              />
                            ) : (
                              <input
                                type={col.type}
                                value={columnFilters[col.id] || ''}
                                onChange={(e) =>
                                  setColumnFilters((prev) => ({
                                    ...prev,
                                    [col.id]: e.target.value,
                                  }))
                                }
                                placeholder={`Filtrar ${col.label.toLowerCase()}…`}
                                className="
                                w-full rounded-lg bg-white/5 p-1 text-xs
                                normal-case
                              "
                              />
                            ))}
                        </div>
                      </th>
                    ))}
                </tr>
              </thead>

              <tbody
                className="
                  divide-y divide-gray-700/50 text-xs
                  sm:text-sm
                "
              >
                {/* PASO 2: Skeleton rows mientras carga la data inicial */}
                {isLoading &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={`skeleton-${i}`} className="animate-pulse">
                      <td className="px-4 py-3">
                        <div className="size-4 rounded bg-gray-700" />
                      </td>
                      {visibleColumns.map((colId) => (
                        <td key={colId} className="px-4 py-3">
                          <div
                            className="h-4 rounded bg-gray-700"
                            style={{
                              width: `${60 + ((i * 17 + colId.length * 7) % 35)}%`,
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}

                {/* Fila nueva: usuario nuevo con los campos vacíos */}
                {filaNueva && (
                  <tr className="h-7 bg-[#22C4D3]/[0.07] text-[13px] text-white [&>td]:border-r [&>td]:border-b [&>td]:border-[#22C4D3]/30">
                    <td className="px-1.5 py-px align-middle">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void guardarFilaNueva()}
                          disabled={guardandoFila}
                          title="Guardar (Enter)"
                          aria-label="Guardar usuario"
                          className="flex size-6 items-center justify-center rounded-md bg-[#22C4D3] text-[#04101f] hover:bg-[#3ad4e2] disabled:opacity-50"
                        >
                          {guardandoFila ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Check className="size-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilaNueva(null)}
                          disabled={guardandoFila}
                          title="Cancelar (Esc)"
                          aria-label="Cancelar"
                          className="flex size-6 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </td>
                    {totalColumns
                      .filter((col) => visibleColumns.includes(col.id))
                      .map((col, i) => {
                        const valor = filaNueva[col.id] ?? '';
                        const poner = (v: string) =>
                          setFilaNueva((f) => ({ ...(f ?? {}), [col.id]: v }));
                        const teclas = (e: React.KeyboardEvent) => {
                          if (e.key === 'Enter') void guardarFilaNueva();
                          if (e.key === 'Escape') setFilaNueva(null);
                        };
                        const campo =
                          'w-full rounded-md border border-transparent bg-white/5 px-1.5 py-0.5 text-[13px] text-white placeholder:text-white/30 focus:border-[#22C4D3]/60 focus:outline-none';
                        if (COLS_NO_EDITABLES.has(col.id)) {
                          return <td key={col.id} className="px-2 py-px" />;
                        }
                        return (
                          <td key={col.id} className="px-2 py-px align-middle">
                            {col.type === 'select' && col.options ? (
                              <select
                                value={valor}
                                onChange={(e) => poner(e.target.value)}
                                onKeyDown={teclas}
                                className={`${campo} [&>option]:bg-[#061c37]`}
                              >
                                <option value="">—</option>
                                {col.options.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={
                                  col.type === 'date'
                                    ? 'date'
                                    : col.id === 'email'
                                      ? 'email'
                                      : 'text'
                                }
                                autoFocus={i === 0}
                                value={valor}
                                onChange={(e) => poner(e.target.value)}
                                onKeyDown={teclas}
                                placeholder={
                                  col.id === 'name' || col.id === 'email'
                                    ? `${col.label} *`
                                    : col.label
                                }
                                className={`${campo} [color-scheme:dark]`}
                              />
                            )}
                          </td>
                        );
                      })}
                  </tr>
                )}

                {!isLoading &&
                  (embebido ? [] : displayedStudents).map((student) => (
                    <tr
                      key={student.id}
                      className={`
                        group h-7 text-[13px] text-white
                        transition-colors duration-100 [&>td]:border-r
                        [&>td]:border-b [&>td]:border-[#1d283a]/40
                        ${selectedStudents.includes(student.id) ? 'bg-[#22C4D3]/[0.07]' : ''}
                    `}
                    >
                      <td className="border-r border-b border-[#1d283a]/40 px-2 py-px align-middle group-hover:bg-[#22C4D3]/5">
                        <input
                          type="checkbox"
                          checked={selectedStudents.includes(student.id)}
                          onChange={() =>
                            setSelectedStudents((prev) =>
                              prev.includes(student.id)
                                ? prev.filter((id) => id !== student.id)
                                : [...prev, student.id]
                            )
                          }
                          className="size-4 rounded-[3px] border-slate-400/60 accent-slate-400"
                        />
                      </td>

                      {totalColumns
                        .filter((col) => visibleColumns.includes(col.id))
                        .map((col) => {
                          let raw = safeToString(
                            getValueForColumn(student, col.id)
                          );
                          if (col.type === 'date' && raw) {
                            const d = new Date(raw);
                            if (!isNaN(d.getTime()))
                              raw = d.toISOString().split('T')[0];
                          }
                          if (col.id === 'programTitle') {
                            return (
                              <td
                                key={col.id}
                                className="
                                  border-r border-b border-[#1d283a]/40 px-2 py-px align-middle whitespace-nowrap group-hover:bg-[#22C4D3]/5
                                "
                              >
                                <select
                                  value={raw}
                                  onChange={(e) =>
                                    updateStudentField(
                                      student.id,
                                      col.id,
                                      e.target.value
                                    )
                                  }
                                  className="
                                    min-w-[120px] rounded bg-gray-800 p-1
                                    text-xs text-white
                                    sm:text-sm
                                  "
                                >
                                  <option value="">-- Seleccionar --</option>
                                  {col.options?.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  onClick={() => {
                                    setCurrentUserId(student.id);
                                    void fetchUserPrograms(student.id);
                                    setShowUserProgramsModal(true);
                                  }}
                                  className="
                                    ml-2 inline-flex items-center gap-1
                                    rounded-full bg-blue-600 px-3 py-1 text-xs
                                    font-medium text-white
                                    hover:bg-blue-700
                                  "
                                >
                                  Ver más
                                </button>
                              </td>
                            );
                          }

                          if (col.id === 'carteraStatus') {
                            // Estado base según el dato del alumno
                            const esAlDiaBase = raw === 'activo';

                            // 🔎 Reglas "No verificado" usando los pagos cargados del alumno actualmente abierto
                            // (solo podemos evaluar para el alumno activo en la modal)
                            const pagosParaEvaluar =
                              student.id === currentUserId ? editablePagos : [];

                            const hoy = new Date();
                            const y = hoy.getFullYear();
                            const m = hoy.getMonth();

                            const pagosMes = pagosParaEvaluar.filter((p) => {
                              const f = p?.fechaPrograma
                                ? new Date(String(p.fechaPrograma))
                                : null;
                              const v =
                                typeof p?.valor === 'number'
                                  ? p.valor
                                  : Number(p?.valor ?? 0);
                              return (
                                f &&
                                !isNaN(f.getTime()) &&
                                f.getFullYear() === y &&
                                f.getMonth() === m &&
                                v > 0
                              );
                            });

                            let etiqueta:
                              'Al día' | 'En cartera' | 'No verificado' =
                              esAlDiaBase ? 'Al día' : 'En cartera';

                            if (pagosMes.length > 0) {
                              const ultimo = [...pagosMes].sort(
                                (a, b) =>
                                  new Date(String(a.fechaPrograma)).getTime() -
                                  new Date(String(b.fechaPrograma)).getTime()
                              )[pagosMes.length - 1];

                              // ✔️ Si el último pago del mes tiene comprobante y está no verificado → "No verificado"
                              if (
                                ultimo?.receiptUrl &&
                                ultimo?.receiptVerified === false
                              ) {
                                etiqueta = 'No verificado';
                              }
                            }

                            const badgeStyles: Record<
                              string,
                              { dot: string; text: string; bg: string }
                            > = {
                              'Al día': {
                                dot: 'bg-emerald-400',
                                text: 'text-emerald-300',
                                bg: 'bg-emerald-500/15 ring-emerald-500/30',
                              },
                              'No verificado': {
                                dot: 'bg-gray-400',
                                text: 'text-gray-300',
                                bg: 'bg-gray-500/15    ring-gray-500/30',
                              },
                            };
                            const badgeStyle = badgeStyles[etiqueta] ?? {
                              dot: 'bg-red-400',
                              text: 'text-red-300',
                              bg: 'bg-red-500/15 ring-red-500/30',
                            };

                            return (
                              <td
                                key={col.id}
                                className="
                                  border-r border-b border-[#1d283a]/40 px-2 py-px align-middle whitespace-nowrap group-hover:bg-[#22C4D3]/5
                                "
                              >
                                <span
                                  className={`
                                    inline-flex items-center gap-1.5
                                    rounded-full px-2.5 py-1 text-xs font-medium
                                    ring-1
                                    ${badgeStyle.bg}
                                    ${badgeStyle.text}
                                  `}
                                  title={etiqueta}
                                >
                                  <span
                                    className={`
                                      size-1.5 rounded-full
                                      ${badgeStyle.dot}
                                    `}
                                  />
                                  {etiqueta}
                                </span>
                                <button
                                  onClick={() => openCarteraModal(student.id)}
                                  className="
                                    ml-2 inline-flex items-center gap-1
                                    rounded-full border border-white/10
                                    bg-white/5 px-2.5 py-1 text-xs font-medium
                                    text-gray-300 transition-colors duration-150
                                    hover:bg-white/10 hover:text-white
                                  "
                                >
                                  Ver más
                                </button>
                              </td>
                            );
                          }

                          // 2) columna Último curso
                          if (col.id === 'courseTitle') {
                            return (
                              <td
                                key={col.id}
                                className="
                                  border-r border-b border-[#1d283a]/40 px-2 py-px align-middle whitespace-nowrap group-hover:bg-[#22C4D3]/5
                                "
                              >
                                <select
                                  value={raw}
                                  onChange={(e) =>
                                    updateStudentField(
                                      student.id,
                                      col.id,
                                      e.target.value
                                    )
                                  }
                                  className="
                                    min-w-[120px] rounded bg-gray-800 p-1
                                    text-xs text-white
                                    sm:text-sm
                                  "
                                >
                                  <option value="">-- Seleccionar --</option>
                                  {col.options?.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  onClick={() => {
                                    setCurrentUserId(student.id);
                                    void fetchUserCourses(student.id);
                                    setShowUserCoursesModal(true);
                                  }}
                                  className="
                                    ml-2 inline-flex items-center gap-1
                                    rounded-full bg-green-600 px-3 py-1 text-xs
                                    font-medium text-white
                                    hover:bg-green-700
                                  "
                                >
                                  Ver más
                                </button>
                              </td>
                            );
                          }

                          // Resto de columnas (select, date, text)
                          return (
                            <td
                              key={col.id}
                              className="
                                border-r border-b border-[#1d283a]/40 px-2 py-px align-middle break-words whitespace-normal
                                group-hover:bg-[#22C4D3]/5
                              "
                            >
                              {col.type === 'select' && col.options ? (
                                <select
                                  value={raw}
                                  onChange={(e) =>
                                    updateStudentField(
                                      student.id,
                                      col.id,
                                      e.target.value
                                    )
                                  }
                                  className={
                                    col.id === 'enrollmentStatus'
                                      ? `field-sizing-content cursor-pointer appearance-none rounded-full border px-2 py-0.5 text-[11px] font-medium focus:outline-none [&>option]:bg-[#061c37] [&>option]:text-white ${
                                          COLOR_ESTADO[raw] ??
                                          'border-white/15 bg-white/5 text-white/70'
                                        }`
                                      : `w-full rounded-lg border border-transparent bg-transparent px-0 py-0.5 text-[12px] text-white/90 transition-all duration-150 hover:border-white/10 hover:bg-white/5 focus:border-[#22C4D3]/40 focus:bg-white/5 focus:outline-none [&>option]:bg-[#061c37]`
                                  }
                                >
                                  <option value="">-- Seleccionar --</option>
                                  {col.options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : col.type === 'date' ? (
                                <FechaCelda
                                  valor={raw}
                                  onGuardar={(v) =>
                                    updateStudentField(student.id, col.id, v)
                                  }
                                />
                              ) : (
                                <input
                                  type="text"
                                  defaultValue={raw}
                                  onBlur={(e) =>
                                    updateStudentField(
                                      student.id,
                                      col.id,
                                      e.target.value
                                    )
                                  }
                                  className="
                                    w-full rounded-lg border border-transparent
                                    bg-transparent px-0 py-0.5 text-[12px]
                                    text-white/90 transition-all duration-150
                                    hover:border-white/10 hover:bg-white/5
                                    focus:border-blue-500/40 focus:bg-white/5
                                    focus:ring-1 focus:ring-blue-500/20
                                    focus:outline-none
                                  "
                                />
                              )}
                            </td>
                          );
                        })}
                    </tr>
                  ))}

                {loadingMore && (
                  <tr>
                    <td
                      colSpan={visibleColumns.length + 1}
                      className="py-4 text-center text-gray-400"
                    >
                      Cargando más…
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {advancedFilterOpen && (
          <AdvancedFilterMenu
            columnId={advancedFilterOpen}
            columnLabel={
              totalColumns.find((c) => c.id === advancedFilterOpen)?.label ??
              advancedFilterOpen
            }
            columnType={
              totalColumns.find((c) => c.id === advancedFilterOpen)?.type ??
              'text'
            }
            allValues={columnFilterOptions[advancedFilterOpen] || []}
            currentFilters={advancedFilters[advancedFilterOpen] || []}
            onApplyFilters={(filters) => {
              setAdvancedFilters((prev) => ({
                ...prev,
                [advancedFilterOpen]: filters,
              }));
              setAdvancedFilterOpen(null);
            }}
            onClose={() => setAdvancedFilterOpen(null)}
            position={advancedFilterMenuPos ?? undefined}
          />
        )}
        {/* Paginación 

       <div className="flex items-center gap-2 text-sm">
        <button
          onClick={() => goToPage(page - 1)}
          disabled={page === 1}
          className="rounded bg-gray-700 px-3 py-1 disabled:opacity-40"
        >
          Anterior
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter((n) => n === 1 || n === totalPages || Math.abs(n - page) <= 2)
          .map((n, i, arr) => (
            <span key={n} className="px-1">
              {arr[i - 1] && n - arr[i - 1] > 1 && '...'}
              <button
                onClick={() => goToPage(n)}
                className={`rounded px-2 py-1 ${
                  page === n ? 'bg-blue-500' : 'bg-gray-700'
                }`}
              >
                {n}
              </button>
            </span>
          ))}
        <input
          type="number"
          value={pageInput}
          onChange={(e) => setPageInput(e.target.value)}
          placeholder="Ir a"
          className="w-20 rounded bg-gray-800 px-2 py-1 text-white"
        />
        <button
          onClick={() => {
            const n = parseInt(pageInput);
            if (!isNaN(n)) goToPage(n);
            setPageInput('');
          }}
          className="rounded bg-gray-700 px-2 py-1"
        >
          Ir
        </button>
      </div>
      
      
      */}

        {showUserProgramsModal && (
          <div
            className="
              fixed inset-0 z-50 flex items-center justify-center bg-black/80
              p-4
            "
          >
            <div
              className="
                w-full max-w-xs rounded-lg bg-white p-6
                dark:bg-gray-800
              "
            >
              <h3
                className="
                  mb-4 text-lg font-semibold text-gray-900
                  dark:text-gray-100
                "
              >
                Programas de {currentUser?.name ?? 'Usuario'}
              </h3>
              <ul className="mb-4 max-h-64 space-y-2 overflow-y-auto">
                {userPrograms.length === 0 ? (
                  <li className="text-gray-500">
                    No inscrito en ningún programa
                  </li>
                ) : (
                  userPrograms.map((p) => (
                    <li
                      key={p.id}
                      className="
                        text-gray-900
                        dark:text-gray-100
                      "
                    >
                      • {p.title}
                    </li>
                  ))
                )}
              </ul>
              <button
                onClick={() => setShowUserProgramsModal(false)}
                className="
                  w-full rounded bg-blue-600 px-4 py-2 text-white transition
                  hover:bg-blue-700
                  focus:ring-2 focus:ring-blue-500 focus:outline-none
                "
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {showUserCoursesModal && (
          <div
            className="
              fixed inset-0 z-50 flex items-center justify-center bg-black/80
              p-4
            "
          >
            <div
              className="
                w-full max-w-xs rounded-lg bg-white p-6
                dark:bg-gray-800
              "
            >
              <h3
                className="
                  mb-4 text-lg font-semibold text-gray-900
                  dark:text-gray-100
                "
              >
                Cursos de {currentUser?.name ?? 'Usuario'}
              </h3>
              <ul className="mb-4 max-h-64 space-y-2 overflow-y-auto">
                {userCourses.length === 0 ? (
                  <li className="text-gray-500">No inscrito en ningún curso</li>
                ) : (
                  userCourses.map((c) => {
                    const instructorName =
                      c.instructorName ?? c.instructor ?? 'Sin instructor';
                    return (
                      <li
                        key={c.id}
                        className="
                          text-gray-900
                          dark:text-gray-100
                        "
                      >
                        <div>• {c.title}</div>
                        <div
                          className="
                            mt-0.5 ml-4 text-xs text-emerald-600
                            dark:text-emerald-400
                          "
                        >
                          👨‍🏫 {instructorName}
                        </div>
                      </li>
                    );
                  })
                )}
              </ul>
              <button
                onClick={() => setShowUserCoursesModal(false)}
                className="
                  w-full rounded bg-blue-600 px-4 py-2 text-white
                  hover:bg-blue-700
                "
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {showAddColumnModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowAddColumnModal(false)}
          >
            <div
              className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#061c37] p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  Agregar columna
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddColumnModal(false)}
                  className="rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Cerrar"
                >
                  <X className="size-5" />
                </button>
              </div>
              <p className="mb-4 text-xs text-white/60">
                {selectedStudents[0]
                  ? 'La columna se agregará para todos. El valor inicial se asignará al primer estudiante seleccionado.'
                  : 'La columna se agregará para todos los estudiantes y quedará vacía.'}
              </p>
              <CustomFieldForm
                selectedUserId={selectedStudents[0]}
                onSaved={() => {
                  setShowAddColumnModal(false);
                  void fetchData();
                }}
              />
            </div>
          </div>
        )}

        {showCommentsModal && selectedStudents.length === 1 && (
          <ComentariosEstudianteModal
            userId={selectedStudents[0]}
            nombre={
              students.find((s) => s.id === selectedStudents[0])?.name ?? ''
            }
            onClose={() => setShowCommentsModal(false)}
          />
        )}

        {showCreateForm && (
          <div
            className="
              bg-opacity-30 fixed inset-0 z-[9999] flex items-center
              justify-center p-4 backdrop-blur-md
            "
          >
            <div
              className="
                relative z-50 w-full max-w-md rounded-lg bg-gray-800 p-6
                shadow-2xl
              "
            >
              {/* Header del formulario con botón de cierre */}
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">
                  Crear Nuevo Usuario
                </h2>
                <button onClick={() => setShowCreateForm(false)}>
                  <X
                    className="
                      size-6 text-gray-300
                      hover:text-white
                    "
                  />
                </button>
              </div>

              {/* Formulario de creación */}
              <div className="space-y-4">
                <input
                  type="text"
                  placeholder="Nombre completo"
                  className="
                    w-full rounded-md border border-gray-600 bg-gray-700 px-3
                    py-2 text-white
                  "
                  value={newUser.firstName}
                  onChange={(e) =>
                    setNewUser({ ...newUser, firstName: e.target.value })
                  }
                  maxLength={60}
                />
                <input
                  type="text"
                  placeholder="Apellido"
                  className="
                    w-full rounded-md border border-gray-600 bg-gray-700 px-3
                    py-2 text-white
                  "
                  value={newUser.lastName}
                  onChange={(e) =>
                    setNewUser({ ...newUser, lastName: e.target.value })
                  }
                />
                <input
                  type="email"
                  placeholder="Correo electrónico"
                  className="
                    w-full rounded-md border border-gray-600 bg-gray-700 px-3
                    py-2 text-white
                  "
                  value={newUser.email}
                  onChange={(e) =>
                    setNewUser({ ...newUser, email: e.target.value })
                  }
                />
                <select
                  className="
                    w-full rounded-md border border-gray-600 bg-gray-700 px-3
                    py-2 text-white
                  "
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({ ...newUser, role: e.target.value })
                  }
                >
                  <option value="admin">Admin</option>
                  <option value="super-admin">super-admin</option>
                  <option value="educador">Educador</option>
                  <option value="estudiante">Estudiante</option>
                </select>
              </div>

              {/* Botón para crear usuario */}
              <button
                onClick={handleCreateUser}
                className="
                  mt-4 flex w-full justify-center rounded-md bg-primary px-4
                  py-2 font-bold text-white
                  hover:bg-secondary
                "
                disabled={creatingUser}
              >
                {creatingUser ? (
                  <Loader2 className="size-5" />
                ) : (
                  'Crear Usuario'
                )}
              </button>
            </div>
          </div>
        )}
        {showPhoneModal && (
          <div
            className="
              fixed inset-0 z-50 flex items-end justify-center bg-black/80
              sm:items-center
            "
          >
            <div
              className="
                h-[95vh] w-full overflow-y-auto rounded-t-3xl bg-gray-900 p-4
                text-white shadow-2xl
                sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-lg sm:p-6
              "
            >
              <button
                onClick={() => setShowPhoneModal(false)}
                className="
                  absolute top-4 right-4 inline-flex size-10 items-center
                  justify-center rounded-full bg-gray-800 text-white transition
                  hover:bg-red-600
                "
                aria-label="Cerrar modal"
              >
                <X size={20} />
              </button>

              <h2
                className="
                  mb-6 pr-12 text-center text-2xl font-bold
                  sm:text-3xl
                "
              >
                Enviar Correo y/o WhatsApp
              </h2>

              {/* Tabs para Email y WhatsApp */}
              <div className="mb-6 flex gap-2 border-b border-gray-700">
                \n{' '}
                <button
                  onClick={() => setSendWhatsapp(false)}
                  className={`
                    px-4 py-2 font-semibold transition
                    ${
                      !sendWhatsapp
                        ? 'border-b-2 border-blue-500 text-blue-400'
                        : `
                          text-gray-400
                          hover:text-white
                        `
                    }
                  `}
                >
                  📧 Correo
                </button>
                <button
                  onClick={() => setSendWhatsapp(true)}
                  className={`
                    px-4 py-2 font-semibold transition
                    ${
                      sendWhatsapp
                        ? 'border-b-2 border-green-500 text-green-400'
                        : `
                          text-gray-400
                          hover:text-white
                        `
                    }
                  `}
                >
                  📱 WhatsApp
                </button>
              </div>

              {/* TAB: CORREO */}
              {!sendWhatsapp && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-semibold">
                      Agregar correo manual
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        placeholder="ejemplo@correo.com"
                        value={newManualEmail}
                        onChange={(e) => setNewManualEmail(e.target.value)}
                        className="flex-1 rounded border bg-gray-800 p-2"
                      />
                      <button
                        onClick={() => {
                          if (newManualEmail.trim()) {
                            setManualEmails([
                              ...manualEmails,
                              newManualEmail.trim(),
                            ]);
                            setNewManualEmail('');
                          }
                        }}
                        className="
                          rounded bg-blue-600 px-4 py-2 font-semibold
                          hover:bg-blue-700
                        "
                      >
                        ➕ Agregar
                      </button>
                    </div>
                  </div>

                  {/* Correos finales */}
                  <div>
                    <h3 className="mb-2 text-lg font-semibold">
                      Correos destinatarios:
                    </h3>
                    <div className="mb-4 flex flex-wrap gap-2">
                      {buildEmailsList().map((email, idx) => (
                        <span
                          key={idx}
                          className="
                            flex items-center rounded-full bg-blue-600 px-3 py-1
                          "
                        >
                          {email}
                          <button
                            onClick={() =>
                              setManualEmails((prev) =>
                                prev.filter((e) => e !== email)
                              )
                            }
                            className="ml-2"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                      {buildEmailsList().length === 0 && (
                        <div className="text-gray-400">
                          Sin correos seleccionados
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Asunto y Mensaje */}
                  <div className="space-y-3">
                    <input
                      type="text"
                      placeholder="Asunto"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="
                        w-full rounded-lg border border-gray-700 bg-gray-800
                        px-4 py-3 text-white placeholder-gray-500 transition
                        focus:border-blue-500 focus:ring-2
                        focus:ring-blue-500/20 focus:outline-none
                      "
                    />
                    <textarea
                      placeholder="Mensaje"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="
                        w-full rounded-lg border border-gray-700 bg-gray-800
                        px-4 py-3 text-white placeholder-gray-500 transition
                        focus:border-blue-500 focus:ring-2
                        focus:ring-blue-500/20 focus:outline-none
                      "
                      rows={5}
                    />
                  </div>

                  {/* Adjuntos */}
                  <div>
                    <label className="mb-3 block text-sm font-semibold">
                      Adjuntos (opcional)
                    </label>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => {
                        setAttachments([
                          ...attachments,
                          ...Array.from(e.target.files ?? []),
                        ]);
                      }}
                      className="text-sm text-gray-300"
                    />
                    {attachments.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {attachments.map((file, idx) => (
                          <div
                            key={idx}
                            className="
                              flex items-center justify-between rounded-lg
                              border border-gray-700 bg-gray-800 px-3 py-2
                            "
                          >
                            <span className="truncate text-sm">
                              {file.name}
                            </span>
                            <button
                              onClick={() =>
                                setAttachments((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="
                                ml-2 shrink-0 text-red-400 transition
                                hover:text-red-600
                              "
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Botón enviar correo */}
                  <div
                    className="
                      mt-6 flex flex-col gap-2
                      sm:flex-row sm:justify-center
                    "
                  >
                    <button
                      onClick={sendEmail}
                      className="
                        w-full rounded-lg bg-blue-600 px-6 py-3 font-semibold
                        text-white transition
                        hover:bg-blue-700
                        active:scale-95
                        disabled:opacity-50
                        sm:w-auto
                      "
                      disabled={loadingEmail}
                    >
                      {loadingEmail ? '⏳ Enviando...' : '✉️ Enviar Correo'}
                    </button>
                    <button
                      onClick={() => setShowPhoneModal(false)}
                      className="
                        w-full rounded-lg bg-gray-700 px-6 py-3 font-semibold
                        text-white transition
                        hover:bg-gray-600
                        active:scale-95
                        sm:w-auto
                      "
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              )}

              {/* TAB: WHATSAPP */}
              {sendWhatsapp && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-semibold">
                      Código de país
                    </label>
                    <input
                      type="text"
                      placeholder="+57"
                      value={codigoPais}
                      onChange={(e) => setCodigoPais(e.target.value)}
                      className="
                        w-full rounded-lg border border-gray-700 bg-gray-800
                        px-4 py-3 text-white placeholder-gray-500 transition
                        focus:border-green-500 focus:ring-2
                        focus:ring-green-500/20 focus:outline-none
                      "
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold">
                      Números de WhatsApp (separados por coma)
                    </label>
                    <textarea
                      placeholder="3001234567, 3007654321"
                      value={numerosLocales}
                      onChange={(e) => setNumerosLocales(e.target.value)}
                      className="
                        w-full rounded-lg border border-gray-700 bg-gray-800
                        px-4 py-3 text-white placeholder-gray-500 transition
                        focus:border-green-500 focus:ring-2
                        focus:ring-green-500/20 focus:outline-none
                      "
                      rows={3}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold">
                      O agregar teléfono manual
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="3001234567"
                        value={newManualPhone}
                        onChange={(e) => setNewManualPhone(e.target.value)}
                        className="
                          flex-1 rounded-lg border border-gray-700 bg-gray-800
                          px-4 py-3 text-white placeholder-gray-500 transition
                          focus:border-green-500 focus:ring-2
                          focus:ring-green-500/20 focus:outline-none
                        "
                      />
                      <button
                        onClick={() => {
                          if (newManualPhone.trim()) {
                            setNumerosLocales(
                              numerosLocales.trim()
                                ? `${numerosLocales}, ${newManualPhone.trim()}`
                                : newManualPhone.trim()
                            );
                            setNewManualPhone('');
                          }
                        }}
                        className="
                          rounded-lg bg-green-600 px-4 py-3 font-semibold
                          transition
                          hover:bg-green-700
                          active:scale-95
                        "
                      >
                        ➕ Agregar
                      </button>
                    </div>
                  </div>

                  {/* Números finales procesados */}
                  <div>
                    <h3 className="mb-2 text-lg font-semibold">
                      Números finales de WhatsApp:
                    </h3>
                    <div className="mb-4 flex flex-wrap gap-2">
                      {buildWhatsappNumbers().length > 0 ? (
                        buildWhatsappNumbers().map((phone, idx) => (
                          <span
                            key={idx}
                            className="
                              flex items-center rounded-full bg-green-600 px-3
                              py-1
                            "
                          >
                            {phone}
                          </span>
                        ))
                      ) : (
                        <div className="text-gray-400">Sin números válidos</div>
                      )}
                    </div>
                  </div>

                  {/* Seleccionar plantilla de WhatsApp */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="block text-sm font-semibold">
                        Seleccionar plantilla (opcional)
                      </label>
                      {waError && (
                        <button
                          onClick={() => void loadWhatsAppTemplates()}
                          className="
                            rounded bg-yellow-600 px-2 py-1 text-xs transition
                            hover:bg-yellow-700
                          "
                        >
                          🔄 Reintentar
                        </button>
                      )}
                    </div>
                    {waLoading ? (
                      <div
                        className="
                          rounded bg-gray-800 p-3 text-sm text-gray-400
                        "
                      >
                        ⏳ Cargando plantillas...
                      </div>
                    ) : waError ? (
                      <div
                        className="
                          rounded border border-red-600/50 bg-red-900/30 p-3
                          text-sm text-red-400
                        "
                      >
                        ⚠️ {waError}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <select
                          value={waSelectedTemplate}
                          onChange={(e) =>
                            setWaSelectedTemplate(e.target.value)
                          }
                          className="w-full rounded bg-gray-800 p-2 text-white"
                        >
                          <option value="__TEXT_ONLY__">
                            Texto personalizado
                          </option>
                          {waTemplates.length > 0 && (
                            <>
                              <optgroup label="Plantillas disponibles">
                                {waTemplates.map((tpl) => (
                                  <option key={tpl.name} value={tpl.name}>
                                    {tpl.label || tpl.name} ({tpl.language})
                                  </option>
                                ))}
                              </optgroup>
                            </>
                          )}
                        </select>
                        {waSelectedTemplate !== '__TEXT_ONLY__' && (
                          <button
                            onClick={() => setShowTemplatePreview(true)}
                            className="
                              w-full rounded bg-blue-600 px-3 py-1.5 text-sm
                              transition
                              hover:bg-blue-700
                            "
                          >
                            👁️ Ver preview
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Asunto y Mensaje para WhatsApp */}
                  <div>
                    <input
                      type="text"
                      placeholder="Asunto (opcional)"
                      value={waSubjectText}
                      onChange={(e) => setWaSubjectText(e.target.value)}
                      className="mb-2 w-full rounded bg-gray-800 p-2"
                    />
                    <textarea
                      placeholder="Mensaje"
                      value={waMessageText}
                      onChange={(e) => setWaMessageText(e.target.value)}
                      className="
                        w-full rounded-lg border border-gray-700 bg-gray-800
                        px-4 py-3 text-white placeholder-gray-500 transition
                        focus:border-green-500 focus:ring-2
                        focus:ring-green-500/20 focus:outline-none
                      "
                      rows={5}
                    />
                  </div>

                  {/* Botón enviar WhatsApp */}
                  <div
                    className="
                      mt-6 flex flex-col gap-2
                      sm:flex-row sm:justify-center
                    "
                  >
                    <button
                      onClick={sendWhatsApp}
                      className="
                        w-full rounded-lg bg-green-600 px-6 py-3 font-semibold
                        text-white transition
                        hover:bg-green-700
                        active:scale-95
                        disabled:opacity-50
                        sm:w-auto
                      "
                      disabled={loadingWhatsApp}
                    >
                      {loadingWhatsApp ? '⏳ Enviando...' : '💬 WhatsApp'}
                    </button>
                    <button
                      onClick={() => setShowPhoneModal(false)}
                      className="
                        w-full rounded-lg bg-gray-700 px-6 py-3 font-semibold
                        text-white transition
                        hover:bg-gray-600
                        active:scale-95
                        sm:w-auto
                      "
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {showMassiveEditModal && (
          <div
            className="
              fixed inset-0 z-50 flex items-center justify-center bg-black/80
              p-3 backdrop-blur-md
              sm:p-4
            "
          >
            <div
              className="
                flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden
                rounded-[28px] border border-white/10 bg-gray-900 text-white
                shadow-2xl shadow-black/50
              "
            >
              <div
                className="
                  shrink-0 border-b border-white/10 bg-gradient-to-r
                  from-gray-950 via-gray-900 to-gray-950 px-5 py-4
                  sm:px-8 sm:py-4
                "
              >
                <div
                  className="
                    flex items-start justify-between gap-3
                    lg:flex-row lg:items-start lg:justify-between
                  "
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className="
                          text-xl font-semibold tracking-tight
                          sm:text-2xl
                        "
                      >
                        Editar Masivamente
                      </h2>
                      <span
                        className="
                          inline-flex rounded-full border border-blue-500/30
                          bg-blue-500/10 px-3 py-1 text-[11px] font-semibold
                          tracking-[0.16em] text-blue-200 uppercase
                        "
                      >
                        {selectedStudents.length} seleccionados
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMassiveEditModal(false)}
                    className="
                      inline-flex size-11 items-center justify-center
                      rounded-2xl border border-white/10 bg-white/5
                      text-gray-300 transition
                      hover:bg-white/10 hover:text-white
                      focus:ring-2 focus:ring-blue-500/50 focus:outline-none
                    "
                    aria-label="Cerrar modal de edicion masiva"
                  >
                    <X className="size-5" />
                  </button>
                </div>
              </div>

              <div
                className="
                  modern-scrollbar flex-1 overflow-y-auto p-5
                  sm:px-8 sm:py-6
                "
              >
                <div
                  className="
                    grid gap-6
                    xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)_minmax(0,1.4fr)]
                  "
                >
                  <section
                    className="
                      overflow-hidden rounded-3xl border border-white/10
                      bg-white/[0.03]
                    "
                  >
                    <div className="border-b border-white/10 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span
                            className="
                              inline-flex rounded-full border border-white/10
                              bg-white/5 px-2.5 py-1 text-[11px] font-medium
                              tracking-[0.16em] text-gray-300 uppercase
                            "
                          >
                            Paso 1
                          </span>
                          <h3 className="mt-3 text-base font-semibold text-white">
                            Estudiantes seleccionados
                          </h3>
                        </div>

                        <span
                          className="
                            inline-flex items-center gap-2 rounded-full border
                            border-white/10 bg-white/5 px-3 py-1 text-xs
                            font-medium text-gray-200
                          "
                        >
                          <Users className="size-3.5 text-blue-300" />
                          {massiveEditSelectedStudents.length}
                        </span>
                      </div>
                    </div>

                    <div
                      className="
                        modern-scrollbar space-y-3 p-5
                        xl:max-h-[52vh] xl:overflow-y-auto xl:pr-3
                      "
                    >
                      {massiveEditSelectedStudents.length === 0 ? (
                        <div
                          className="
                            flex min-h-44 items-center justify-center
                            rounded-2xl border border-dashed border-white/10
                            bg-gray-950/40 px-6 text-center text-sm
                            text-gray-400
                          "
                        >
                          No hay estudiantes seleccionados.
                        </div>
                      ) : (
                        massiveEditSelectedStudents.map((student) => (
                          <div
                            key={student.id}
                            className="
                              rounded-2xl border border-white/10 bg-gray-950/70
                              p-4 transition
                              hover:border-white/20
                            "
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className="
                                  flex size-11 shrink-0 items-center
                                  justify-center rounded-2xl bg-blue-500/15
                                  text-sm font-semibold text-blue-200
                                "
                              >
                                {student.name.trim().charAt(0).toUpperCase() ||
                                  'U'}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p
                                  className="
                                    truncate text-sm font-semibold text-white
                                  "
                                >
                                  {student.name}
                                </p>
                                <p className="truncate text-xs text-gray-400">
                                  {student.email}
                                </p>

                                <div
                                  className="
                                    mt-3 grid gap-2 text-[11px]
                                    sm:grid-cols-2
                                  "
                                >
                                  <div
                                    className="
                                      rounded-xl border border-white/10
                                      bg-white/5 px-3 py-2 text-gray-300
                                    "
                                  >
                                    <span
                                      className="
                                        block text-[10px] tracking-[0.16em]
                                        text-gray-500 uppercase
                                      "
                                    >
                                      Programa
                                    </span>
                                    <span
                                      className="
                                        mt-1 block truncate text-xs text-white
                                      "
                                    >
                                      {student.programTitle ?? 'Sin programa'}
                                    </span>
                                  </div>

                                  <div
                                    className="
                                      rounded-xl border border-white/10
                                      bg-white/5 px-3 py-2 text-gray-300
                                    "
                                  >
                                    <span
                                      className="
                                        block text-[10px] tracking-[0.16em]
                                        text-gray-500 uppercase
                                      "
                                    >
                                      �ltimo curso
                                    </span>
                                    <span
                                      className="
                                        mt-1 block truncate text-xs text-white
                                      "
                                    >
                                      {student.courseTitle ?? 'Sin curso'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  <section
                    className="
                      overflow-hidden rounded-3xl border border-white/10
                      bg-white/[0.03]
                    "
                  >
                    <div className="border-b border-white/10 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span
                            className="
                              inline-flex rounded-full border border-white/10
                              bg-white/5 px-2.5 py-1 text-[11px] font-medium
                              tracking-[0.16em] text-gray-300 uppercase
                            "
                          >
                            Paso 2
                          </span>
                          <h3 className="mt-3 text-base font-semibold text-white">
                            Campos a editar
                          </h3>
                        </div>

                        <span
                          className="
                            rounded-full border border-blue-500/20
                            bg-blue-500/10 px-3 py-1 text-xs font-medium
                            text-blue-200
                          "
                        >
                          {massiveEditSelectedColumns.length} activos
                        </span>
                      </div>

                      <div className="relative mt-4">
                        <Search
                          className="
                            pointer-events-none absolute top-1/2 left-4 size-4
                            -translate-y-1/2 text-gray-500
                          "
                        />
                        <input
                          type="text"
                          placeholder="Buscar campo por nombre..."
                          className="
                            w-full rounded-2xl border border-gray-700
                            bg-gray-950/80 py-3 pr-4 pl-11 text-sm text-white
                            placeholder:text-gray-500
                            focus:border-blue-500 focus:ring-2
                            focus:ring-blue-500/40 focus:outline-none
                          "
                          value={searchFieldTerm}
                          onChange={(e) => setSearchFieldTerm(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="border-b border-white/10 px-5 py-4">
                      {massiveEditSelectedColumns.length === 0 ? (
                        <p className="text-sm text-gray-500">
                          A�n no has seleccionado campos para editar.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {massiveEditSelectedColumns.map((column) => (
                            <button
                              key={column.id}
                              type="button"
                              onClick={() =>
                                handleMassiveFieldToggle(column.id)
                              }
                              className="
                                inline-flex items-center gap-2 rounded-full
                                border border-blue-500/20 bg-blue-500/10 px-3
                                py-1.5 text-xs font-medium text-blue-100
                                transition
                                hover:bg-blue-500/20
                              "
                            >
                              <span>{column.label}</span>
                              <X className="size-3.5" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      className="
                        modern-scrollbar space-y-3 p-5
                        xl:max-h-[52vh] xl:overflow-y-auto xl:pr-3
                      "
                    >
                      {filteredColumns.length === 0 ? (
                        <div
                          className="
                            flex min-h-44 items-center justify-center
                            rounded-2xl border border-dashed border-white/10
                            bg-gray-950/40 px-6 text-center text-sm
                            text-gray-400
                          "
                        >
                          No se encontraron campos con ese termino.
                        </div>
                      ) : (
                        filteredColumns.map((column) => {
                          const isSelected = selectedMassiveFields.includes(
                            column.id
                          );

                          return (
                            <button
                              key={column.id}
                              type="button"
                              onClick={() =>
                                handleMassiveFieldToggle(column.id)
                              }
                              className={
                                isSelected
                                  ? `
                                    w-full rounded-2xl border border-blue-500/40
                                    bg-blue-500/12 p-4 text-left shadow-lg
                                    shadow-blue-500/10 transition
                                  `
                                  : `
                                    w-full rounded-2xl border border-white/10
                                    bg-gray-950/50 p-4 text-left transition
                                    hover:border-white/20 hover:bg-white/[0.04]
                                  `
                              }
                            >
                              <div
                                className="
                                  flex items-start justify-between gap-3
                                "
                              >
                                <div>
                                  <div
                                    className="
                                      flex flex-wrap items-center gap-2
                                    "
                                  >
                                    <span
                                      className="
                                        text-sm font-semibold text-white
                                      "
                                    >
                                      {column.label}
                                    </span>
                                    <span
                                      className="
                                        rounded-full border border-white/10
                                        bg-white/5 px-2 py-0.5 text-[11px]
                                        text-gray-300
                                      "
                                    >
                                      {getMassiveFieldTypeLabel(column.type)}
                                    </span>
                                  </div>
                                  <p
                                    className="
                                      mt-2 text-xs leading-5 text-gray-400
                                    "
                                  >
                                    {getMassiveFieldHelpText(column)}
                                  </p>
                                </div>

                                <span
                                  className={
                                    isSelected
                                      ? `
                                        inline-flex size-8 items-center
                                        justify-center rounded-full bg-blue-500
                                        text-white
                                      `
                                      : `
                                        inline-flex size-8 items-center
                                        justify-center rounded-full border
                                        border-white/10 bg-white/5 text-gray-500
                                      `
                                  }
                                >
                                  <Check className="size-4" />
                                </span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </section>

                  <section
                    className="
                      overflow-hidden rounded-3xl border border-white/10
                      bg-white/[0.03]
                    "
                  >
                    <div className="border-b border-white/10 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span
                            className="
                              inline-flex rounded-full border border-white/10
                              bg-white/5 px-2.5 py-1 text-[11px] font-medium
                              tracking-[0.16em] text-gray-300 uppercase
                            "
                          >
                            Paso 3
                          </span>
                          <h3 className="mt-3 text-base font-semibold text-white">
                            Valores nuevos
                          </h3>
                        </div>

                        <span
                          className="
                            rounded-full border border-white/10 bg-white/5 px-3
                            py-1 text-xs font-medium text-gray-200
                          "
                        >
                          {massiveConfiguredFieldsCount}/
                          {massiveEditSelectedColumns.length}
                        </span>
                      </div>
                    </div>

                    <div
                      className="
                        modern-scrollbar space-y-4 p-5
                        xl:max-h-[52vh] xl:overflow-y-auto xl:pr-3
                      "
                    >
                      {massiveEditSelectedColumns.length === 0 ? (
                        <div
                          className="
                            flex min-h-52 items-center justify-center
                            rounded-2xl border border-dashed border-white/10
                            bg-gray-950/40 px-6 text-center text-sm
                            text-gray-400
                          "
                        >
                          Selecciona uno o m�s campos en el panel central para
                          habilitar sus controles de edici�n.
                        </div>
                      ) : (
                        <div
                          className="
                            grid gap-4
                            md:grid-cols-2
                          "
                        >
                          {massiveEditSelectedColumns.map((column) => {
                            const shouldSpanFull =
                              column.type === 'select' ||
                              column.id === 'programTitle' ||
                              column.id === 'courseTitle';
                            const currentValue =
                              massiveEditFields[column.id] ?? '';

                            return (
                              <div
                                key={column.id}
                                className={
                                  shouldSpanFull
                                    ? `
                                      rounded-2xl border border-white/10
                                      bg-gray-950/70 p-4 shadow-inner
                                      md:col-span-2
                                    `
                                    : `
                                      rounded-2xl border border-white/10
                                      bg-gray-950/70 p-4 shadow-inner
                                    `
                                }
                              >
                                <div
                                  className="
                                    mb-4 flex items-start justify-between gap-3
                                  "
                                >
                                  <div>
                                    <div
                                      className="
                                        flex flex-wrap items-center gap-2
                                      "
                                    >
                                      <label
                                        className="
                                          text-sm font-semibold text-white
                                        "
                                      >
                                        {column.label}
                                      </label>
                                      <span
                                        className="
                                          rounded-full border border-white/10
                                          bg-white/5 px-2.5 py-1 text-[11px]
                                          text-gray-300
                                        "
                                      >
                                        {getMassiveFieldTypeLabel(column.type)}
                                      </span>
                                    </div>
                                    <p
                                      className="
                                        mt-2 text-xs leading-5 text-gray-400
                                      "
                                    >
                                      {getMassiveFieldHelpText(column)}
                                    </p>
                                  </div>

                                  <span
                                    className={
                                      currentValue
                                        ? `
                                          rounded-full border
                                          border-emerald-500/20
                                          bg-emerald-500/10 px-2.5 py-1
                                          text-[11px] text-emerald-200
                                        `
                                        : `
                                          rounded-full border border-white/10
                                          bg-white/5 px-2.5 py-1 text-[11px]
                                          text-gray-400
                                        `
                                    }
                                  >
                                    {currentValue ? 'Configurado' : 'Pendiente'}
                                  </span>
                                </div>

                                {renderMassiveEditInput(column)}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>

              <div
                className="
                  shrink-0 border-t border-white/10 bg-gray-950/80 px-5 py-4
                  sm:px-8
                "
              >
                <div
                  className="
                    flex flex-col gap-4
                    lg:flex-row lg:items-center lg:justify-between
                  "
                >
                  <div
                    className="
                      flex flex-wrap items-center gap-2 text-sm text-gray-300
                    "
                  >
                    <span
                      className="
                        rounded-full border border-white/10 bg-white/5 px-3 py-1
                      "
                    >
                      {selectedStudents.length} estudiantes
                    </span>
                    <span
                      className="
                        rounded-full border border-white/10 bg-white/5 px-3 py-1
                      "
                    >
                      {selectedMassiveFields.length} campos
                    </span>
                    <span
                      className="
                        rounded-full border border-white/10 bg-white/5 px-3 py-1
                      "
                    >
                      {massiveConfiguredFieldsCount} configurados
                    </span>
                  </div>

                  <div
                    className="
                      flex flex-col-reverse gap-3
                      sm:flex-row sm:items-center
                    "
                  >
                    <button
                      type="button"
                      onClick={() => setShowMassiveEditModal(false)}
                      className="
                        w-full rounded-2xl border border-white/10 bg-white/5
                        px-5 py-3 text-sm font-medium text-gray-200 transition
                        hover:bg-white/10
                        focus:ring-2 focus:ring-gray-400/40 focus:outline-none
                        sm:w-auto
                      "
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleMassiveEditSave}
                      disabled={isSavingMassiveEdit}
                      className="
                        hover:bg-primary-700
                        focus:ring-primary-400
                        w-full rounded-2xl bg-primary px-5 py-3 text-sm
                        font-semibold text-white transition
                        focus:ring-2 focus:outline-none
                        disabled:cursor-not-allowed disabled:opacity-70
                        sm:w-auto
                      "
                    >
                      <span className="flex items-center justify-center gap-2">
                        {isSavingMassiveEdit && (
                          <Loader2 className="size-4 animate-spin" />
                        )}
                        {isSavingMassiveEdit
                          ? 'Guardando cambios...'
                          : 'Guardar Cambios'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {showCarteraModal && currentUser && (
          <div className="showCarteraModal cartera-embed-visible fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="flex h-[95vh] w-full flex-col overflow-hidden rounded-t-3xl bg-gray-100 text-gray-900 shadow-2xl ring-1 ring-black/5 sm:h-auto sm:max-h-[90vh] sm:max-w-[min(100vw-1rem,72rem)] sm:rounded-2xl dark:bg-gray-900 dark:text-gray-100 dark:ring-white/10">
              {/* CABECERA (degradado Artiefy) */}
              <div
                className="
                  relative z-10 flex shrink-0 items-center justify-between gap-3
                  bg-gradient-to-r from-[#01142B] via-[#06294a] to-[#0e7490]
                  px-4 py-3 text-white shadow-md
                  sm:px-6
                "
              >
                <div className="flex items-center gap-2 sm:gap-3">
                  <Image
                    src="/artiefy-logo.png"
                    alt="Artiefy"
                    width={140}
                    height={42}
                    className="h-6 w-auto object-contain sm:h-8"
                  />
                  <span className="rounded-lg bg-white px-1.5 py-1">
                    <Image
                      src="/logo-ponao.png"
                      alt="PONAO"
                      width={140}
                      height={42}
                      className="h-4 w-auto object-contain sm:h-6"
                    />
                  </span>
                </div>
                <div className="text-right leading-tight">
                  <p className="hidden text-[10px] font-semibold tracking-[0.18em] text-cyan-200/80 sm:block">
                    POLITÉCNICO NACIONAL DE ARTES Y OFICIOS
                  </p>
                  <h3 className="text-sm font-extrabold tracking-wide sm:text-lg">
                    FACTURA PAGO
                  </h3>
                </div>
              </div>

              {/* CUERPO CON SCROLL (cabecera y pie quedan fijos) */}
              <div className="scroll-cartera min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-4">
                {/* DATOS DEL ESTUDIANTE */}
                <div className="px-3 pt-4 sm:px-6">
                  <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                    <div className="mb-3 flex items-center gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 text-base font-bold text-white shadow-md">
                        {(currentUser.name ?? '?')
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase())
                          .join('')}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-lg leading-tight font-bold text-gray-900 dark:text-white">
                          {currentUser.name ?? '-'}
                        </p>
                        <span
                          className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            currentUser.carteraStatus === 'activo'
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                              : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              currentUser.carteraStatus === 'activo'
                                ? 'bg-green-500'
                                : 'bg-red-500'
                            }`}
                          />
                          {currentUser.carteraStatus === 'activo'
                            ? 'Al día'
                            : 'En cartera'}
                        </span>
                      </div>
                    </div>
                    <dl
                      className="
                    grid grid-cols-2 gap-1.5 text-xs
                    sm:grid-cols-4
                  "
                    >
                      {[
                        {
                          label: 'Documento',
                          valor: documentoCartera,
                          color: 'bg-purple-50 dark:bg-purple-900/20',
                        },
                        {
                          label: 'Celular',
                          valor: currentUser.phone,
                          color: 'bg-green-50 dark:bg-green-900/20',
                        },
                        {
                          label: 'Modalidad',
                          valor: currentUser.modalidad ?? 'virtual',
                          color: 'bg-orange-50 dark:bg-orange-900/20',
                        },
                        {
                          label: 'Ciudad',
                          valor: currentUser.city,
                          color: 'bg-indigo-50 dark:bg-indigo-900/20',
                        },
                        {
                          label: 'Programa',
                          valor: programaCarteraTitulo,
                          color: 'bg-pink-50 dark:bg-pink-900/20',
                          ancho: true,
                        },
                        {
                          label: 'Dirección',
                          valor: currentUser.address,
                          color: 'bg-yellow-50 dark:bg-yellow-900/20',
                          ancho: true,
                        },
                      ].map(({ label, valor, color, ancho }) => (
                        <div
                          key={label}
                          className={`min-w-0 rounded-md px-2.5 py-1.5 ${color} ${ancho ? 'col-span-2' : ''}`}
                        >
                          <dt
                            className="
                          text-[10px] font-medium tracking-wide text-gray-500
                          uppercase
                          dark:text-gray-400
                        "
                          >
                            {label}
                            {label === 'Programa' &&
                              opcionesProgramaCartera.length > 1 && (
                                <span className="ml-1 font-normal tracking-normal text-pink-600 normal-case dark:text-pink-300">
                                  · Selecciona el programa a facturar de la
                                  persona
                                </span>
                              )}
                          </dt>
                          <dd
                            className="
                          truncate font-medium text-gray-900
                          dark:text-gray-100
                        "
                            title={valor ?? undefined}
                          >
                            {label === 'Programa' &&
                            opcionesProgramaCartera.length > 1 ? (
                              <select
                                value={currentProgramId ?? ''}
                                onChange={(e) => {
                                  if (e.target.value && currentUserId) {
                                    void openCarteraModal(
                                      currentUserId,
                                      e.target.value
                                    );
                                  }
                                }}
                                title="Ver la cartera de otro programa"
                                className="-mx-1 w-full cursor-pointer truncate rounded-md border border-pink-200 bg-white/70 px-1 py-0.5 text-xs font-medium text-gray-900 outline-none focus:ring-2 focus:ring-pink-300 dark:border-pink-800 dark:bg-gray-900/40 dark:text-gray-100"
                              >
                                {opcionesProgramaCartera.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.title}
                                    {userPrograms.some(
                                      (u) => String(u.id) === p.id
                                    )
                                      ? ''
                                      : ' (ya no inscrito)'}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              (valor ?? '-')
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>

                {/* Pagos en otros programas: solo el aviso (el selector está en Programa) */}
                {pagosOtrosProgramas.length > 0 && (
                  <p className="mx-3 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 sm:mx-6 dark:border-amber-500/40 dark:bg-amber-900/20 dark:text-amber-200">
                    ⚠️ Este estudiante tiene pagos registrados en otro programa:{' '}
                    {pagosOtrosProgramas
                      .map(
                        (p) =>
                          `${p.title} (${p.cuotas} pago${p.cuotas === 1 ? '' : 's'}, ${formatCOP(p.total)})`
                      )
                      .join(' · ')}
                    . No se han borrado: elígelo en “Programa” para verlos.
                  </p>
                )}

                {/* TABLA DE PAGOS */}
                <div
                  className="
                  space-y-4 p-3
                  sm:p-6
                "
                >
                  <div
                    className="
                    flex flex-col gap-3
                    sm:flex-row sm:items-center sm:justify-between
                  "
                  >
                    <h4 className="text-sm font-semibold tracking-wide text-gray-900 uppercase dark:text-white">
                      Detalle de pagos
                    </h4>
                    <div className="w-full space-y-2 sm:w-auto sm:min-w-[440px]">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                          <p className="text-[10px] font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
                            Programa
                          </p>
                          <p className="text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                            {formatCOP(price)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 dark:border-green-800/60 dark:bg-green-900/20">
                          <p className="text-[10px] font-medium tracking-wide text-green-700 uppercase dark:text-green-400">
                            Pagado
                          </p>
                          <p className="text-sm font-bold text-green-700 tabular-nums dark:text-green-400">
                            {formatCOP(pagadoCuotasCartera)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 dark:border-cyan-800/60 dark:bg-cyan-900/20">
                          <p className="text-[10px] font-medium tracking-wide text-cyan-700 uppercase dark:text-cyan-400">
                            Valor cuota
                          </p>
                          <p className="text-sm font-bold text-cyan-700 tabular-nums dark:text-cyan-300">
                            {formatCOP(valorCuotaCartera)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 dark:border-red-800/60 dark:bg-red-900/20">
                          <p className="text-[10px] font-medium tracking-wide text-red-600 uppercase dark:text-red-400">
                            Restante
                          </p>
                          <p className="text-sm font-bold text-red-600 tabular-nums dark:text-red-400">
                            {formatCOP(restanteCartera)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all"
                            style={{ width: `${avanceCartera}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium whitespace-nowrap text-gray-500 tabular-nums dark:text-gray-400">
                          {cuotasPagadasCartera} de 12 cuotas · {avanceCartera}%
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300">
                        {proximaCuotaCartera ? (
                          <>
                            Por pagar ahora:{' '}
                            <strong className="text-gray-900 tabular-nums dark:text-white">
                              Cuota {proximaCuotaCartera.numero} ·{' '}
                              {formatCOP(proximaCuotaCartera.valor)}
                            </strong>
                            {proximaCuotaCartera.fecha
                              ? ` · vence ${fechaColombia(proximaCuotaCartera.fecha)}`
                              : ''}
                          </>
                        ) : price > 0 && restanteCartera <= 0 ? (
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            Programa pagado completo
                          </strong>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <div className="scroll-cartera -mx-3 overflow-x-auto bg-white px-3 sm:mx-0 sm:overflow-x-auto sm:rounded-2xl sm:border sm:border-gray-200 sm:px-0 sm:shadow-sm dark:bg-gray-800 dark:sm:border-gray-700">
                    <table className="min-w-full border-separate border-spacing-0 text-sm">
                      <thead className="text-gray-600 dark:text-gray-300">
                        <tr>
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            PRODUCTO
                          </th>
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            N° PAGO{' '}
                          </th>
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            FECHA PROGRAMADA
                          </th>
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            FECHA REAL DE PAGO
                          </th>
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            MÉTODO DE PAGO
                          </th>
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-right text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            VALOR
                          </th>

                          {/* 👇 NUEVA COLUMNA */}
                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-center text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            VERIFICADO
                          </th>

                          <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-right text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                            ACCIONES
                          </th>
                        </tr>
                      </thead>

                      {/* ───────────────────────────────────────────────────────── */}
                      {/* TABLA: 12 cuotas (ahora con select en Método de pago) */}
                      {/* ───────────────────────────────────────────────────────── */}
                      <tbody>
                        {Array.from({ length: 12 }, (_, idx) => {
                          const cuotaNum = idx + 1;
                          const row = editablePagos[idx] ?? {};
                          const rawValor =
                            (typeof row.valor === 'number'
                              ? row.valor
                              : Number(row.valor ?? 0)) || 0;

                          return (
                            <tr
                              key={`cuota-${cuotaNum}`}
                              className="bg-white transition-colors hover:bg-cyan-50/60 dark:bg-gray-800 dark:hover:bg-gray-700/40"
                            >
                              {/* PRODUCTO (franja: verde pagada, roja vencida) */}
                              <td
                                className={`border-l-4 ${
                                  rawValor > 0
                                    ? 'border-l-emerald-400'
                                    : String(row.fechaPrograma ?? '') !== '' &&
                                        String(row.fechaPrograma) <
                                          new Date().toISOString().slice(0, 10)
                                      ? 'border-l-red-400'
                                      : 'border-l-transparent'
                                } border-b border-gray-100 px-2 py-1.5 align-middle dark:border-gray-700/60`}
                              >
                                <input
                                  type="text"
                                  value={row.concepto ?? `Cuota ${cuotaNum}`}
                                  onChange={(e) =>
                                    handleCuotaChange(
                                      idx,
                                      'concepto',
                                      e.target.value
                                    )
                                  }
                                  className="h-8 w-20 rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                />
                              </td>

                              {/* N° PAGO */}
                              <td className="border-b border-gray-100 px-1.5 py-2 text-center align-middle dark:border-gray-700/60">
                                <input
                                  type="text"
                                  value={String(
                                    row.nro_pago ?? row.nroPago ?? cuotaNum
                                  )}
                                  onChange={(e) =>
                                    handleCuotaChange(
                                      idx,
                                      'nro_pago',
                                      e.target.value
                                    )
                                  }
                                  className="size-8 rounded-full border border-transparent bg-cyan-50 p-0 text-center text-xs font-bold text-cyan-700 outline-none focus:border-cyan-500 dark:bg-cyan-900/40 dark:text-cyan-300"
                                />
                              </td>

                              {/* FECHA PROGRAMADA */}
                              <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                <input
                                  type="date"
                                  value={
                                    typeof editablePagos[idx]?.fechaPrograma ===
                                    'string'
                                      ? (editablePagos[idx]!
                                          .fechaPrograma as string)
                                      : toISODateLike(
                                          editablePagos[idx]?.fechaPrograma
                                        )
                                  }
                                  onChange={(e) =>
                                    handleCuotaChange(
                                      idx,
                                      'fechaPrograma',
                                      e.target.value
                                    )
                                  }
                                  className="h-8 w-[8rem] rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                />
                              </td>

                              {/* FECHA REAL DE PAGO */}
                              <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                <input
                                  type="date"
                                  value={
                                    typeof editablePagos[idx]?.fechaRealPago ===
                                    'string'
                                      ? (editablePagos[idx]!
                                          .fechaRealPago as string)
                                      : toISODateLike(
                                          editablePagos[idx]?.fechaRealPago
                                        )
                                  }
                                  onChange={(e) =>
                                    handleCuotaChange(
                                      idx,
                                      'fechaRealPago',
                                      e.target.value
                                    )
                                  }
                                  className="h-8 w-[8rem] rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                />
                              </td>

                              {/* MÉTODO */}
                              <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                <select
                                  value={row.metodo ?? ''}
                                  onChange={(e) =>
                                    handleCuotaChange(
                                      idx,
                                      'metodo',
                                      e.target.value
                                    )
                                  }
                                  className="h-8 w-28 rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                >
                                  <option value="">—</option>
                                  <option value="Transferencia">
                                    Transferencia
                                  </option>
                                  <option value="Artiefy">Artiefy</option>
                                </select>
                              </td>

                              {/* VALOR */}
                              <td className="border-b border-gray-100 px-1.5 py-2 text-right align-middle tabular-nums dark:border-gray-700/60">
                                <div
                                  className="
                                  flex flex-col items-end
                                  gap-1
                                "
                                >
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={formatCOP(rawValor)}
                                    onChange={(e) =>
                                      handleCuotaChange(
                                        idx,
                                        'valor',
                                        e.target.value
                                      )
                                    }
                                    className="h-8 w-24 rounded-lg border border-transparent bg-transparent px-2 text-right text-xs text-gray-900 tabular-nums [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                  />
                                  {valorCuotaCartera > 0 && (
                                    <span
                                      className="text-[10px] whitespace-nowrap text-gray-400 tabular-nums dark:text-gray-500"
                                      title="Valor a pagar en esta cuota (programa ÷ 12)"
                                    >
                                      de {formatCOP(valorCuotaCartera)}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* VERIFICADO */}
                              <td className="border-b border-gray-100 px-1.5 py-2 text-center align-middle dark:border-gray-700/60">
                                <div className="flex flex-col items-center gap-1">
                                  <span
                                    className={`
                                    rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap
                                    ${
                                      editablePagos[idx]?.receiptVerified
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                        : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300'
                                    }
                                  `}
                                    title="Estado de verificación del comprobante"
                                  >
                                    {editablePagos[idx]?.receiptVerified
                                      ? 'Verificado'
                                      : 'No verificado'}
                                  </span>

                                  {editablePagos[idx]?.verifiedReceiptUrl && (
                                    <a
                                      href={
                                        editablePagos[idx]
                                          .verifiedReceiptUrl as string
                                      }
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[11px] underline"
                                      title={
                                        editablePagos[idx]
                                          ?.verifiedReceiptName ??
                                        'Comprobante verificado'
                                      }
                                    >
                                      Ver verificado
                                    </a>
                                  )}
                                </div>
                              </td>

                              <td className="border-b border-gray-100 px-1.5 py-2 text-right align-middle dark:border-gray-700/60">
                                <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                  {/* Guardar */}
                                  <button
                                    type="button"
                                    onClick={() => savePagoRow(idx)}
                                    disabled={savingRows.has(idx)}
                                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-400/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                    title="Guardar cambios de esta cuota"
                                  >
                                    {savingRows.has(idx) ? (
                                      <>
                                        <svg
                                          className="size-3.5 animate-spin"
                                          viewBox="0 0 24 24"
                                          fill="none"
                                        >
                                          <circle
                                            className="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            strokeWidth="4"
                                          />
                                          <path
                                            className="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z"
                                          />
                                        </svg>
                                        Guardando…
                                      </>
                                    ) : (
                                      <>
                                        <svg
                                          viewBox="0 0 20 20"
                                          fill="currentColor"
                                          className="size-3.5"
                                        >
                                          <path d="M3 4a2 2 0 012-2h7l5 5v9a2 2 0 01-2 2H5a2 2 0 01-2-2V4zM5 4v4h6V4H5z" />
                                        </svg>
                                        Guardar
                                      </>
                                    )}
                                  </button>

                                  {/* Subir comprobante */}
                                  <button
                                    type="button"
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      e.currentTarget.classList.add(
                                        'ring-2',
                                        'ring-blue-400',
                                        'border-2',
                                        'border-blue-500',
                                        'shadow-lg',
                                        'shadow-blue-400/50',
                                        'bg-blue-700'
                                      );
                                    }}
                                    onDragLeave={(e) => {
                                      e.currentTarget.classList.remove(
                                        'ring-2',
                                        'ring-blue-400',
                                        'border-2',
                                        'border-blue-500',
                                        'shadow-lg',
                                        'shadow-blue-400/50',
                                        'bg-blue-700'
                                      );
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      e.currentTarget.classList.remove(
                                        'ring-2',
                                        'ring-blue-400',
                                        'border-2',
                                        'border-blue-500',
                                        'shadow-lg',
                                        'shadow-blue-400/50',
                                        'bg-blue-700'
                                      );
                                      const files = e.dataTransfer?.files;
                                      if (files && files.length > 0) {
                                        setPendingRowForReceipt(idx);
                                        setReceiptUploadFile(files[0]);
                                        setShowReceiptUploadModal(true);
                                      }
                                    }}
                                    onClick={() => {
                                      setPendingRowForReceipt(idx);
                                      setShowReceiptUploadModal(true);
                                      setReceiptUploadFile(null);
                                    }}
                                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 focus:ring-2 focus:ring-blue-400/60 focus:outline-none dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                                    title="Subir comprobante 1"
                                  >
                                    <svg
                                      viewBox="0 0 20 20"
                                      fill="currentColor"
                                      className="size-3.5"
                                    >
                                      <path d="M3 16a2 2 0 002 2h10a2 2 0 002-2v-5h-2v5H5V5h5V3H5a2 2 0 00-2 2v11z" />
                                      <path d="M15 3h-3V1h5v5h-2V3z" />
                                      <path d="M10 14l4-4h-3V5H9v5H6l4 4z" />
                                    </svg>
                                    Subir
                                  </button>

                                  {/* Ver comprobante (si existe) */}
                                  {editablePagos[idx]?.receiptUrl ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openReceiptPreview(
                                          editablePagos[idx].receiptUrl!,
                                          editablePagos[idx]?.receiptName ??
                                            'Comprobante'
                                        )
                                      }
                                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 text-xs font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-700/60"
                                      title={
                                        editablePagos[idx]?.receiptName ??
                                        'Ver comprobante'
                                      }
                                    >
                                      <svg
                                        viewBox="0 0 20 20"
                                        fill="currentColor"
                                        className="size-3.5"
                                      >
                                        <path d="M10 3c-5 0-8 7-8 7s3 7 8 7 8-7 8-7-3-7-8-7zm0 2a5 5 0 110 10A5 5 0 0110 5zm0 2a3 3 0 100 6 3 3 0 000-6z" />
                                      </svg>
                                      Ver
                                    </button>
                                  ) : (
                                    <span
                                      className="inline-flex h-7 cursor-not-allowed items-center gap-1 rounded-lg border border-dashed border-gray-200 px-2 text-xs text-gray-400 dark:border-gray-700 dark:text-gray-500"
                                      title="Sin comprobante"
                                    >
                                      <svg
                                        viewBox="0 0 20 20"
                                        fill="currentColor"
                                        className="size-3.5"
                                      >
                                        <path d="M10 3c-5 0-8 7-8 7l2 2s3-7 6-7 6 7 6 7l2-2s-3-7-8-7z" />
                                      </svg>
                                      Ver
                                    </span>
                                  )}

                                  {/* Badge de verificación (compacto) */}
                                  <span
                                    className={`
                                    hidden items-center
                                    gap-1 rounded-full px-2
                                    py-0.5 text-[10px] font-semibold 2xl:inline-flex
                                    ${
                                      editablePagos[idx]?.receiptVerified
                                        ? `
                                          bg-green-100 text-green-700 ring-1
                                          ring-green-600/20
                                          dark:bg-green-900/40
                                          dark:text-green-300
                                        `
                                        : `
                                          bg-gray-100 text-gray-700 ring-1
                                          ring-gray-600/20
                                          dark:bg-gray-800 dark:text-gray-300
                                        `
                                    }
                                  `}
                                    title="Estado de verificación del comprobante"
                                  >
                                    <svg
                                      viewBox="0 0 20 20"
                                      fill="currentColor"
                                      className="size-3"
                                      aria-hidden="true"
                                    >
                                      {editablePagos[idx]?.receiptVerified ? (
                                        <path d="M16.707 5.293l-8 8-4-4 1.414-1.414L8.707 10.586l6.293-6.293 1.707 1z" />
                                      ) : (
                                        <path d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-5H9v2h2v-2zm0-8H9v6h2V5z" />
                                      )}
                                    </svg>
                                    {editablePagos[idx]?.receiptVerified
                                      ? 'Verificado'
                                      : 'No verificado'}
                                  </span>

                                  {/* Verificar (solo si hay comprobante) */}
                                  {!!editablePagos[idx]?.receiptUrl && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const nro_pago = Number(
                                          editablePagos[idx]?.nro_pago ??
                                            editablePagos[idx]?.nroPago ??
                                            idx + 1
                                        );
                                        const verifiedBy =
                                          clerkUser?.id ?? null; // ID real del admin (o null si no está logueado)
                                        const programIdNum = currentProgramId
                                          ? Number(currentProgramId)
                                          : null;

                                        const res = await fetch(
                                          '/api/super-admin/enroll_user_program/programsUser/pagos/verify',
                                          {
                                            method: 'POST',
                                            headers: {
                                              'Content-Type':
                                                'application/json',
                                            },
                                            body: JSON.stringify({
                                              userId: carteraUserId,
                                              programId: programIdNum,
                                              nro_pago,
                                              verified: true,
                                              verifiedBy,
                                            }),
                                          }
                                        );

                                        if (!res.ok) {
                                          const data = await res
                                            .json()
                                            .catch(() => ({}));
                                          alert(
                                            isErrorResponse(data)
                                              ? data.error
                                              : 'No se pudo verificar'
                                          );
                                          return;
                                        }

                                        const pagosRefrescados =
                                          await fetchPagosUsuarioPrograma(
                                            carteraUserId!,
                                            String(currentProgramId)
                                          );
                                        {
                                          const base =
                                            mapPagosToEditable(
                                              pagosRefrescados
                                            );
                                          setPagosBase(base);
                                          setEditablePagos(base);
                                        }
                                        alert('✅ Comprobante verificado');
                                      }}
                                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-amber-500 px-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600 focus:ring-2 focus:ring-amber-400/60 focus:outline-none"
                                      title="Marcar como verificado"
                                    >
                                      <svg
                                        viewBox="0 0 20 20"
                                        fill="currentColor"
                                        className="size-3.5"
                                      >
                                        <path d="M10 2l2.39 4.84 5.34.78-3.86 3.76.91 5.31L10 14.77 4.22 16.7l.91-5.31L1.27 7.62l5.34-.78L10 2z" />
                                      </svg>
                                      Verificar
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>

                      <tfoot>
                        {/* Encabezado plan */}
                        <tr>
                          <td colSpan={5} className="p-3">
                            <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-900/60">
                              <span
                                className="
                                font-semibold text-gray-700
                                dark:text-gray-200
                              "
                              >
                                PLAN / VALOR PROGRAMA
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                className="h-9 w-36 rounded-lg border border-gray-200 bg-white px-2 text-right text-sm font-semibold text-gray-900 tabular-nums shadow-sm transition outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                                value={price ? String(price) : ''} // muestra 150000
                                onChange={(e) => {
                                  // acepta 150000, 150.000, 150,000 → siempre queda 150000
                                  const onlyDigits = e.target.value.replace(
                                    /\D/g,
                                    ''
                                  );
                                  setPrice(
                                    onlyDigits ? parseInt(onlyDigits, 10) : 0
                                  );
                                }}
                                onBlur={handleSavePrice}
                              />
                            </div>
                          </td>
                        </tr>

                        {/* Valor pagado */}
                        <tr>
                          <td colSpan={5} className="p-3">
                            <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-3 dark:border-green-800/60 dark:bg-green-900/20">
                              <span className="font-semibold text-green-700 tabular-nums dark:text-green-400">
                                VALOR PAGADO
                              </span>
                              <span className="font-semibold text-green-700 tabular-nums dark:text-green-400">
                                {formatCOP(
                                  editablePagos
                                    .slice(0, 12)
                                    .reduce((sum, p) => {
                                      const v =
                                        typeof p?.valor === 'number'
                                          ? p.valor
                                          : Number(p?.valor ?? 0);
                                      return sum + (Number.isFinite(v) ? v : 0);
                                    }, 0)
                                )}
                              </span>
                            </div>
                          </td>
                        </tr>

                        {/* Deuda restante */}
                        <tr>
                          <td colSpan={5} className="p-3">
                            <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-800/60 dark:bg-red-900/20">
                              <span className="font-semibold text-red-700 tabular-nums dark:text-red-400">
                                DEUDA RESTANTE
                              </span>
                              <span className="font-semibold text-red-700 tabular-nums dark:text-red-400">
                                {formatCOP(
                                  price -
                                    editablePagos
                                      .slice(0, 12)
                                      .reduce((sum, p) => {
                                        const v =
                                          typeof p?.valor === 'number'
                                            ? p.valor
                                            : Number(p?.valor ?? 0);
                                        return (
                                          sum + (Number.isFinite(v) ? v : 0)
                                        );
                                      }, 0)
                                )}
                              </span>
                            </div>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                    {/* ───────────────────────────────────────────────────────── */}
                    {/* TABLA APARTE: Conceptos especiales (13, 14, 15) */}
                    {/* ───────────────────────────────────────────────────────── */}
                    <div className="mt-8">
                      <h4 className="mb-3 text-sm font-semibold tracking-wide text-gray-900 uppercase dark:text-white">
                        Conceptos especiales
                      </h4>
                      <div className="scroll-cartera overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
                        <table className="min-w-full border-separate border-spacing-0 text-sm">
                          <thead className="text-gray-600 dark:text-gray-300">
                            <tr>
                              <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                                PRODUCTO
                              </th>
                              <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                                FECHA PROGRAMADA
                              </th>
                              <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                                FECHA REAL DE PAGO
                              </th>
                              <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-left text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                                MÉTODO DE PAGO
                              </th>
                              <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-right text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                                VALOR
                              </th>
                              <th className="border-b border-gray-200 bg-white px-2 py-2.5 text-right text-[11px] font-semibold tracking-wide text-gray-500 uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                                ACCIONES
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {[
                              { label: 'PÓLIZA Y CARNET', idxBase: 12 }, // nroPago 13
                              { label: 'UNIFORME', idxBase: 13 }, // nroPago 14
                              { label: 'DERECHOS DE GRADO', idxBase: 14 }, // nroPago 15
                            ].map(({ label, idxBase }) => {
                              const nroPago = idxBase + 1;
                              const row = editablePagos[idxBase] ?? {};
                              const rawValor =
                                (typeof row.valor === 'number'
                                  ? row.valor
                                  : Number(row.valor ?? 0)) || 0;

                              return (
                                <tr
                                  key={`especial-${nroPago}`}
                                  className="bg-white transition-colors hover:bg-cyan-50/60 dark:bg-gray-800 dark:hover:bg-gray-700/40"
                                >
                                  {/* CONCEPTO (editable, se guarda tal cual en 'pagos') */}
                                  <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                    <input
                                      type="text"
                                      value={row.concepto ?? label}
                                      onChange={(e) =>
                                        handleCuotaChange(
                                          idxBase,
                                          'concepto',
                                          e.target.value
                                        )
                                      }
                                      className="h-8 w-40 rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                    />
                                  </td>

                                  {/* FECHA PROGRAMADA */}
                                  <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                    <input
                                      type="date"
                                      value={
                                        typeof editablePagos[idxBase]
                                          ?.fechaPrograma === 'string'
                                          ? (editablePagos[idxBase]!
                                              .fechaPrograma as string)
                                          : toISODateLike(
                                              editablePagos[idxBase]
                                                ?.fechaPrograma
                                            )
                                      }
                                      onChange={(e) =>
                                        handleCuotaChange(
                                          idxBase,
                                          'fechaPrograma',
                                          e.target.value
                                        )
                                      }
                                      className="h-8 w-[8rem] rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                    />
                                  </td>

                                  {/* FECHA REAL DE PAGO */}
                                  <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                    <input
                                      type="date"
                                      value={
                                        typeof editablePagos[idxBase]
                                          ?.fechaRealPago === 'string'
                                          ? (editablePagos[idxBase]!
                                              .fechaRealPago as string)
                                          : toISODateLike(
                                              editablePagos[idxBase]
                                                ?.fechaRealPago
                                            )
                                      }
                                      onChange={(e) =>
                                        handleCuotaChange(
                                          idxBase,
                                          'fechaRealPago',
                                          e.target.value
                                        )
                                      }
                                      className="h-8 w-[8rem] rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                    />
                                  </td>

                                  {/* SELECT MÉTODO */}
                                  <td className="border-b border-gray-100 p-1.5 align-middle dark:border-gray-700/60">
                                    <select
                                      value={row.metodo ?? ''}
                                      onChange={(e) =>
                                        handleCuotaChange(
                                          idxBase,
                                          'metodo',
                                          e.target.value
                                        )
                                      }
                                      className="h-8 w-28 rounded-lg border border-transparent bg-transparent px-2 text-xs text-gray-900 [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                    >
                                      <option value="">—</option>
                                      <option value="Transferencia">
                                        Transferencia
                                      </option>
                                      <option value="Artiefy">Artiefy</option>
                                    </select>
                                  </td>

                                  {/* VALOR + acciones */}
                                  <td className="border-b border-gray-100 px-1.5 py-2 text-right align-middle tabular-nums dark:border-gray-700/60">
                                    <div
                                      className="
                                      flex flex-col items-end gap-1
                                      sm:flex-row sm:items-center sm:justify-end
                                    "
                                    >
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={formatCOP(rawValor)}
                                        onChange={(e) =>
                                          handleCuotaChange(
                                            idxBase,
                                            'valor',
                                            e.target.value
                                          )
                                        }
                                        className="h-8 w-24 rounded-lg border border-transparent bg-transparent px-2 text-right text-xs text-gray-900 tabular-nums [color-scheme:light] transition outline-none hover:border-gray-200 hover:bg-white focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:text-gray-100 dark:[color-scheme:dark] dark:hover:border-gray-600 dark:hover:bg-gray-900 dark:focus:bg-gray-900"
                                      />
                                    </div>
                                  </td>
                                  <td className="border-b border-gray-100 px-1.5 py-2 text-right align-middle tabular-nums dark:border-gray-700/60">
                                    <div
                                      className="
                                      flex flex-col items-end gap-1
                                      sm:flex-row sm:items-center sm:justify-end
                                    "
                                    >
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => savePagoRow(idxBase)}
                                          disabled={savingRows.has(idxBase)}
                                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-400/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                          {savingRows.has(idxBase) ? (
                                            <>
                                              <svg
                                                className="size-3 animate-spin"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                              >
                                                <circle
                                                  className="opacity-25"
                                                  cx="12"
                                                  cy="12"
                                                  r="10"
                                                  stroke="currentColor"
                                                  strokeWidth="4"
                                                />
                                                <path
                                                  className="opacity-75"
                                                  fill="currentColor"
                                                  d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z"
                                                />
                                              </svg>
                                              Guardando…
                                            </>
                                          ) : (
                                            'Guardar'
                                          )}
                                        </button>

                                        <button
                                          type="button"
                                          onDragOver={(e) => {
                                            e.preventDefault();
                                            e.currentTarget.classList.add(
                                              'ring-2',
                                              'ring-blue-400',
                                              'border-2',
                                              'border-blue-500',
                                              'shadow-lg',
                                              'shadow-blue-400/50',
                                              'bg-blue-700'
                                            );
                                          }}
                                          onDragLeave={(e) => {
                                            e.currentTarget.classList.remove(
                                              'ring-2',
                                              'ring-blue-400',
                                              'border-2',
                                              'border-blue-500',
                                              'shadow-lg',
                                              'shadow-blue-400/50',
                                              'bg-blue-700'
                                            );
                                          }}
                                          onDrop={(e) => {
                                            e.preventDefault();
                                            e.currentTarget.classList.remove(
                                              'ring-2',
                                              'ring-blue-400',
                                              'border-2',
                                              'border-blue-500',
                                              'shadow-lg',
                                              'shadow-blue-400/50',
                                              'bg-blue-700'
                                            );
                                            const files = e.dataTransfer?.files;
                                            if (files && files.length > 0) {
                                              setPendingRowForReceipt(idxBase);
                                              setReceiptUploadFile(files[0]);
                                              setShowReceiptUploadModal(true);
                                            }
                                          }}
                                          onClick={() => {
                                            setPendingRowForReceipt(idxBase);
                                            setShowReceiptUploadModal(true);
                                            setReceiptUploadFile(null);
                                          }}
                                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 focus:ring-2 focus:ring-blue-400/60 focus:outline-none dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                                        >
                                          Subir
                                        </button>

                                        {editablePagos[idxBase]?.receiptUrl && (
                                          <a
                                            href={
                                              editablePagos[idxBase]
                                                .receiptUrl as string
                                            }
                                            target="_blank"
                                            rel="noreferrer"
                                            className="ml-1 text-xs underline"
                                            title={
                                              editablePagos[idxBase]
                                                ?.receiptName ?? 'Comprobante'
                                            }
                                          >
                                            Ver
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* input global para subir comprobantes */}
                    <input
                      ref={fileInputPagoRef}
                      type="file"
                      accept="application/pdf,image/png,image/jpeg"
                      className="hidden"
                      onChange={onReceiptChange}
                    />
                  </div>
                  {/* Acciones de cartera (cuando NO está al día) */}
                  {currentUser.carteraStatus !== 'activo' && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                      <button
                        onClick={markCarteraActivo}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95"
                      >
                        ✓ Marcar AL DÍA
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs font-medium text-gray-500 dark:text-gray-400">
                          Subir comprobante de pago
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.currentTarget.classList.add(
                                'ring-2',
                                'ring-blue-400',
                                'border-2',
                                'border-blue-500',
                                'shadow-lg',
                                'shadow-blue-400/50',
                                'bg-blue-700'
                              );
                            }}
                            onDragLeave={(e) => {
                              e.currentTarget.classList.remove(
                                'ring-2',
                                'ring-blue-400',
                                'border-2',
                                'border-blue-500',
                                'shadow-lg',
                                'shadow-blue-400/50',
                                'bg-blue-700'
                              );
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.currentTarget.classList.remove(
                                'ring-2',
                                'ring-blue-400',
                                'border-2',
                                'border-blue-500',
                                'shadow-lg',
                                'shadow-blue-400/50',
                                'bg-blue-700'
                              );
                              const files = e.dataTransfer?.files;
                              if (files && files.length > 0) {
                                setCarteraReceipt(files[0]);
                                setShowCarteraReceiptUploadModal(true);
                              }
                            }}
                            onClick={() => {
                              setCarteraReceipt(null);
                              setShowCarteraReceiptUploadModal(true);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 active:scale-95 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                          >
                            Subir comprobante general
                          </button>

                          {carteraReceipt && (
                            <p className="mt-2 w-full text-xs text-gray-500">
                              Archivo seleccionado:{' '}
                              <strong>{carteraReceipt.name}</strong>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Contenido específico para impresión - agregarlo después del botón imprimir */}
                  <div
                    id="printable-invoice"
                    className="
                    pointer-events-none hidden
                    print:block
                  "
                    style={{
                      backgroundColor: 'white',
                      padding: '40px 48px',
                      color: 'black',
                      fontFamily: 'Arial, sans-serif',
                      fontSize: '12px',
                      lineHeight: '1.4',
                      position: 'relative',
                      overflow: 'visible',
                      minWidth: '794px',
                      maxWidth: '900px',
                      width: '100%',
                      boxSizing: 'border-box',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        marginBottom: '16px',
                        paddingBottom: '12px',
                        borderBottom: '2px solid black',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/artiefy-logo.png"
                          alt="Artiefy"
                          style={{
                            height: '56px',
                            width: 'auto',
                            objectFit: 'contain',
                            display: 'block',
                            maxWidth: '180px',
                          }}
                        />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/logo-ponao.png"
                          alt="PONAO"
                          style={{
                            height: '56px',
                            width: 'auto',
                            objectFit: 'contain',
                            display: 'block',
                            maxWidth: '180px',
                          }}
                        />
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p
                          style={{
                            fontSize: '11px',
                            fontWeight: '600',
                            color: 'black',
                            margin: '0 0 4px 0',
                          }}
                        >
                          POLITÉCNICO NACIONAL DE ARTES Y OFICIOS
                        </p>
                        <h3
                          style={{
                            fontSize: '16px',
                            fontWeight: 'bold',
                            color: 'black',
                            margin: '0',
                          }}
                        >
                          FACTURA PAGO DE MATRÍCULA
                        </h3>
                      </div>
                    </div>

                    {/* Info estudiante */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '2px 20px',
                        marginBottom: '10px',
                        fontSize: '12px',
                      }}
                    >
                      <p style={{ margin: '2px 0' }}>
                        <strong>NOMBRE:</strong> {currentUser?.name}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>DOCUMENTO:</strong> {documentoCartera ?? '-'}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>CELULAR:</strong> {currentUser?.phone ?? '-'}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>EMAIL:</strong> {currentUser?.email ?? '-'}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>PROGRAMA:</strong>{' '}
                        {programaCarteraTitulo ?? '-'}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>FECHA:</strong>{' '}
                        {new Date().toISOString().split('T')[0]}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>DIRECCIÓN:</strong>{' '}
                        {currentUser?.address ?? '-'}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>CIUDAD:</strong> {currentUser?.city ?? '-'}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>ESTADO:</strong> {estadoCarteraUI}
                      </p>
                      <p style={{ margin: '2px 0' }}>
                        <strong>FIN SUSCRIPCIÓN:</strong>
                        {currentUser?.subscriptionEndDate
                          ? new Date(currentUser.subscriptionEndDate)
                              .toISOString()
                              .split('T')[0]
                          : '-'}
                      </p>
                    </div>

                    {/* Tabla de pagos solo con información, sin inputs */}
                    <table
                      className="
                      mb-6 w-full border-collapse border border-black text-sm
                    "
                      style={{
                        pageBreakAfter: 'always',
                        marginBottom: '0',
                        width: '100%',
                        tableLayout: 'fixed',
                      }}
                    >
                      <thead>
                        <tr className="bg-white">
                          <th
                            style={{
                              border: '1px solid black',
                              padding: '3px 5px',
                              textAlign: 'left',
                              fontWeight: 'bold',
                              color: 'black',
                              fontSize: '10px',
                            }}
                          >
                            PRODUCTO
                          </th>
                          <th
                            style={{
                              border: '1px solid black',
                              padding: '3px 5px',
                              textAlign: 'center',
                              fontWeight: 'bold',
                              color: 'black',
                              fontSize: '10px',
                            }}
                          >
                            N° PAGO
                          </th>
                          <th
                            style={{
                              border: '1px solid black',
                              padding: '3px 5px',
                              textAlign: 'left',
                              fontWeight: 'bold',
                              color: 'black',
                              fontSize: '10px',
                            }}
                          >
                            FECHA PROGRAMADA
                          </th>
                          <th
                            style={{
                              border: '1px solid black',
                              padding: '3px 5px',
                              textAlign: 'left',
                              fontWeight: 'bold',
                              color: 'black',
                              fontSize: '10px',
                            }}
                          >
                            FECHA REAL DE PAGO
                          </th>
                          <th
                            style={{
                              border: '1px solid black',
                              padding: '3px 5px',
                              textAlign: 'left',
                              fontWeight: 'bold',
                              color: 'black',
                              fontSize: '10px',
                            }}
                          >
                            MÉTODO DE PAGO
                          </th>
                          <th
                            style={{
                              border: '1px solid black',
                              padding: '3px 5px',
                              textAlign: 'right',
                              fontWeight: 'bold',
                              color: 'black',
                              fontSize: '10px',
                            }}
                          >
                            VALOR
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Primero las 12 cuotas */}
                        {Array.from({ length: 12 }, (_, idx) => {
                          const cuotaNum = idx + 1;
                          const row = editablePagos[idx] ?? {};
                          const valor =
                            typeof row.valor === 'number'
                              ? row.valor
                              : Number(row.valor ?? 0);

                          return (
                            <tr
                              key={`print-cuota-${cuotaNum}`}
                              className="bg-white"
                            >
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.concepto ?? `Cuota ${cuotaNum}`}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  textAlign: 'center',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.nro_pago ?? row.nroPago ?? cuotaNum}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.fechaPrograma
                                  ? fechaColombia(row.fechaPrograma)
                                  : '-'}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.fechaRealPago
                                  ? fechaColombia(
                                      row.fechaRealPago as string | Date
                                    )
                                  : '-'}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.metodo ?? '-'}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  textAlign: 'right',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {formatCOP(valor)}
                              </td>
                            </tr>
                          );
                        })}

                        {/* Luego los conceptos especiales */}
                        {[
                          { label: 'PÓLIZA Y CARNET', idxBase: 12 },
                          { label: 'UNIFORME', idxBase: 13 },
                          { label: 'DERECHOS DE GRADO', idxBase: 14 },
                        ].map(({ label, idxBase }) => {
                          const row = editablePagos[idxBase] ?? {};
                          const valor =
                            typeof row.valor === 'number'
                              ? row.valor
                              : Number(row.valor ?? 0);

                          return (
                            <tr
                              key={`print-especial-${idxBase}`}
                              className="bg-white"
                            >
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  fontWeight: 'bold',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.concepto ?? label}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  textAlign: 'center',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {idxBase + 1}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.fechaPrograma
                                  ? fechaColombia(
                                      row.fechaPrograma as string | Date
                                    )
                                  : '-'}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.fechaRealPago
                                  ? fechaColombia(
                                      row.fechaRealPago as string | Date
                                    )
                                  : '-'}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {row.metodo ?? '-'}
                              </td>
                              <td
                                style={{
                                  border: '1px solid black',
                                  padding: '3px 5px',
                                  textAlign: 'right',
                                  color: 'black',
                                  fontSize: '10px',
                                }}
                              >
                                {formatCOP(valor)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Totales */}
                    <div
                      style={{
                        marginTop: '20px',
                        paddingTop: '12px',
                        borderTop: '2px solid black',
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '6px',
                        fontSize: '13px',
                        width: '100%',
                        backgroundColor: 'white',
                        position: 'relative',
                        zIndex: 10,
                        clear: 'both',
                      }}
                    >
                      <p style={{ margin: '3px 0' }}>
                        <strong>PLAN / VALOR PROGRAMA:</strong>{' '}
                        {formatCOP(price)}
                      </p>
                      <p style={{ margin: '3px 0' }}>
                        <strong>VALOR PAGADO:</strong>{' '}
                        {formatCOP(totalesFactura().pagado)}
                      </p>
                      <p style={{ margin: '3px 0', gridColumn: '1 / 2' }}>
                        <strong>DEUDA RESTANTE:</strong>{' '}
                        <span style={{ fontWeight: 'bold', fontSize: '15px' }}>
                          {formatCOP(totalesFactura().deuda)}
                        </span>
                      </p>
                    </div>

                    {/* Pie de página opcional */}
                    <div
                      className="
                      mt-8 border-t border-black pt-4 text-center text-xs
                      text-black
                    "
                    >
                      <p>
                        Este documento es un comprobante de los pagos
                        registrados
                      </p>
                      <p>
                        Fecha de impresión: {new Date().toLocaleString('es-CO')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              {/* Cambios sin guardar: siempre visible encima de los botones. */}
              {cuotasSinGuardar.length > 0 && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-amber-200 bg-amber-50 px-3 py-2 sm:px-6 dark:border-amber-800 dark:bg-amber-950/40">
                  <p className="text-xs font-medium text-amber-800 sm:text-sm dark:text-amber-200">
                    Cambios sin guardar en:{' '}
                    {cuotasSinGuardar.map(nombreCuota).join(', ')}
                  </p>
                  <button
                    type="button"
                    onClick={() => void guardarTodasLasCuotas()}
                    disabled={guardandoTodo}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                  >
                    {guardandoTodo ? 'Guardando…' : '💾 Guardar cambios'}
                  </button>
                </div>
              )}

              {/* FOOTER / BOTONES */}
              <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-gray-200 bg-white/95 p-3 backdrop-blur sm:flex sm:justify-end sm:gap-3 sm:px-6 dark:border-gray-700 dark:bg-gray-800/95">
                <button
                  onClick={handlePrint}
                  className="
                    w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-semibold text-gray-800 shadow-sm transition hover:bg-gray-50
                    active:scale-95
                    sm:w-auto
                    dark:bg-gray-700 dark:text-white
                    dark:hover:bg-gray-600
                  "
                >
                  🖨️ PDF
                </button>

                <button
                  onClick={async () => {
                    const el = document.getElementById('printable-invoice');
                    if (!el) return;

                    // Temporarily show the element for capture
                    el.classList.remove('hidden');
                    el.style.position = 'fixed';
                    el.style.top = '-9999px';
                    el.style.left = '0';
                    el.style.zIndex = '-1';

                    // Inject a style override to neutralize lab() colors
                    const overrideStyle = document.createElement('style');
                    overrideStyle.id = '__h2c_override';
                    overrideStyle.textContent = `
    * {
      color: black !important;
      background-color: white !important;
      border-color: black !important;
      outline-color: transparent !important;
      box-shadow: none !important;
      text-shadow: none !important;
      -webkit-text-fill-color: black !important;
    }
  `;
                    document.head.appendChild(overrideStyle);

                    try {
                      const html2canvas = (await import('html2canvas')).default;

                      const canvas = await html2canvas(el, {
                        backgroundColor: '#ffffff',
                        scale: 2,
                        useCORS: true,
                        allowTaint: false,
                        logging: false,
                        onclone: (clonedDoc: Document) => {
                          Array.from(clonedDoc.styleSheets).forEach(
                            (sheet: CSSStyleSheet) => {
                              try {
                                const rules = Array.from(sheet.cssRules);
                                for (let i = rules.length - 1; i >= 0; i--) {
                                  const rule = rules[i] as CSSRule;
                                  const text = rule.cssText ?? '';
                                  if (
                                    /\blab\(|\boklch\(|\bcolor-mix\(|\blch\(|\boklab\(/.test(
                                      text
                                    )
                                  ) {
                                    sheet.deleteRule(i);
                                  }
                                }
                              } catch {
                                // Cross-origin stylesheets throw on cssRules access — ignore
                              }
                            }
                          );

                          const allEls = clonedDoc.querySelectorAll('*');
                          allEls.forEach((node: Element) => {
                            if (node instanceof HTMLElement) {
                              node.style.setProperty(
                                'color',
                                'black',
                                'important'
                              );
                              node.style.setProperty(
                                'background-color',
                                'white',
                                'important'
                              );
                              node.style.setProperty(
                                'border-color',
                                '#000000',
                                'important'
                              );
                              node.style.setProperty(
                                'box-shadow',
                                'none',
                                'important'
                              );
                              node.style.setProperty(
                                'text-shadow',
                                'none',
                                'important'
                              );
                              node.style.setProperty(
                                '-webkit-text-fill-color',
                                'black',
                                'important'
                              );
                            }
                          });
                        },
                      } as Parameters<typeof html2canvas>[1]);

                      // Convert to blob for multiple export options
                      canvas.toBlob(async (blob: Blob | null) => {
                        if (!blob) {
                          setInfoDialogTitle('Error');
                          setInfoDialogMessage('No se pudo generar la imagen');
                          setInfoDialogOpen(true);
                          return;
                        }

                        // Create object URL for downloads
                        const objectUrl = URL.createObjectURL(blob);
                        const fileName = `factura-${currentUser?.name || 'estudiante'}-${new Date().toISOString().split('T')[0]}.png`;

                        // Detect mobile more reliably
                        const isMobile =
                          /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
                            navigator.userAgent
                          ) || window.innerWidth < 768;

                        // Strategy 1: Try clipboard copy (works on PC and some mobile)
                        let copied = false;
                        try {
                          await navigator.clipboard.write([
                            new window.ClipboardItem({ 'image/png': blob }),
                          ]);
                          copied = true;
                        } catch {
                          // Clipboard not available
                        }

                        if (copied) {
                          // PC: clipboard worked
                          setInfoDialogTitle('✅ Factura copiada');
                          setInfoDialogMessage(
                            'La factura se ha copiado al portapapeles. Puedes pegarla en cualquier chat, correo o documento.'
                          );
                          setInfoDialogOpen(true);
                        } else if (isMobile) {
                          // Mobile: use Web Share API to show all apps
                          try {
                            const file = new File([blob], fileName, {
                              type: 'image/png',
                            });

                            // Try Web Share API with files first (Chrome Android)
                            if (
                              'share' in navigator &&
                              typeof (
                                navigator as unknown as {
                                  share?: (data: {
                                    files?: File[];
                                  }) => Promise<void>;
                                }
                              ).share === 'function'
                            ) {
                              try {
                                await (
                                  navigator as unknown as {
                                    share: (data: {
                                      files: File[];
                                      title: string;
                                    }) => Promise<void>;
                                  }
                                ).share({
                                  files: [file],
                                  title:
                                    'Factura de matrícula - ' +
                                    (currentUser?.name || 'Estudiante'),
                                });
                                setInfoDialogTitle('✅ Factura compartida');
                                setInfoDialogMessage(
                                  'La factura se ha compartido correctamente.'
                                );
                                setInfoDialogOpen(true);
                                return;
                              } catch {
                                // Files not supported, try text-only share
                              }
                            }

                            // Fallback: Share as image URL (open in new tab for manual save)
                            const shareUrl = objectUrl;
                            window.open(shareUrl, '_blank');

                            setInfoDialogTitle(
                              '📤 Abre la imagen para compartir'
                            );
                            setInfoDialogMessage(
                              'La imagen se ha abierto en una nueva pestaña. Mantén presionada sobre ella y selecciona "Compartir" para enviarla por WhatsApp, Telegram, etc.'
                            );
                            setInfoDialogOpen(true);
                          } catch (e) {
                            console.error('Web Share error:', e);
                            // Final fallback: download
                            const downloadLink = document.createElement('a');
                            downloadLink.href = objectUrl;
                            downloadLink.download = fileName;
                            downloadLink.click();
                            setInfoDialogTitle('📥 Factura descargada');
                            setInfoDialogMessage(
                              'La factura se ha descargado. Abre el archivo y compártela desde ahí.'
                            );
                            setInfoDialogOpen(true);
                          }
                        } else {
                          // Desktop fallback: download directly
                          const downloadLink = document.createElement('a');
                          downloadLink.href = objectUrl;
                          downloadLink.download = fileName;
                          downloadLink.click();
                          setInfoDialogTitle('📥 Factura descargada');
                          setInfoDialogMessage(
                            'La factura se ha descargado como imagen PNG. Puedes compartirla desde tus archivos o usar "Imprimir / Guardar PDF" para obtener un PDF.'
                          );
                          setInfoDialogOpen(true);
                        }

                        // Cleanup
                        setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
                      }, 'image/png');
                    } catch (err) {
                      console.error('Error en html2canvas:', err);
                      setInfoDialogTitle('No se pudo copiar');
                      setInfoDialogMessage(
                        'No se pudo generar la imagen. Intenta usar "Imprimir / Guardar PDF".'
                      );
                      setInfoDialogOpen(true);
                    } finally {
                      // Always restore
                      el.classList.add('hidden');
                      el.style.position = '';
                      el.style.top = '';
                      el.style.left = '';
                      el.style.zIndex = '';
                      document.getElementById('__h2c_override')?.remove();
                    }
                  }}
                  className="
                    w-full rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-semibold
                    text-white transition
                    hover:bg-blue-700
                    active:scale-95
                    sm:w-auto
                    dark:bg-blue-500
                    dark:hover:bg-blue-600
                  "
                >
                  📤 Compartir
                </button>

                <button
                  onClick={cerrarCartera}
                  className="
                    w-full rounded-xl bg-gray-900 px-3 py-2.5 text-sm font-semibold
                    text-white transition
                    hover:bg-black
                    active:scale-95
                    sm:w-auto
                    dark:bg-gray-600
                    dark:hover:bg-gray-700
                  "
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ✅ MODAL: Drag & Drop para comprobantes */}
        {showReceiptUploadModal && (
          <div
            className="
              cartera-embed-visible fixed inset-0 z-50 flex items-center
              justify-center bg-black/80 p-4
            "
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <div
              className="
                w-full max-w-md animate-fade-in rounded-xl bg-white p-8
                shadow-2xl
                dark:bg-gray-800
              "
            >
              {/* Header */}
              <div className="mb-6">
                <h2
                  className="
                    text-2xl font-bold text-gray-900
                    dark:text-white
                  "
                >
                  📋 Subir Comprobante
                </h2>
                <p
                  className="
                    mt-1 text-sm text-gray-600
                    dark:text-gray-400
                  "
                >
                  Carga un PDF o imagen del comprobante de pago
                </p>
              </div>

              {/* Información de la cuota */}
              {pendingRowForReceipt !== null &&
                editablePagos[pendingRowForReceipt] && (
                  <div
                    className="
                      mb-6 rounded-lg border-2 border-amber-200 bg-amber-50 p-4
                      dark:border-amber-700 dark:bg-amber-900/30
                    "
                  >
                    <h3
                      className="
                        mb-3 font-semibold text-amber-900
                        dark:text-amber-100
                      "
                    >
                      📍 Información{' '}
                      {pendingRowForReceipt >= 12
                        ? 'del Concepto'
                        : 'de la Cuota'}
                    </h3>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p
                          className="
                            text-xs font-medium text-amber-700
                            dark:text-amber-300
                          "
                        >
                          {pendingRowForReceipt >= 12 ? 'Número' : 'Cuota #'}
                        </p>
                        <p
                          className="
                            mt-1 font-semibold text-gray-900
                            dark:text-white
                          "
                        >
                          {pendingRowForReceipt + 1}
                        </p>
                      </div>
                      <div>
                        <p
                          className="
                            text-xs font-medium text-amber-700
                            dark:text-amber-300
                          "
                        >
                          {pendingRowForReceipt >= 12 ? 'Producto' : 'Concepto'}
                        </p>
                        <p
                          className="
                            mt-1 font-semibold text-gray-900
                            dark:text-white
                          "
                        >
                          {pendingRowForReceipt === 12
                            ? 'PÓLIZA Y CARNET'
                            : pendingRowForReceipt === 13
                              ? 'UNIFORME'
                              : pendingRowForReceipt === 14
                                ? 'DERECHOS DE GRADO'
                                : editablePagos[pendingRowForReceipt]
                                    .concepto ||
                                  `Cuota ${pendingRowForReceipt + 1}`}
                        </p>
                      </div>
                      <div>
                        <p
                          className="
                            text-xs font-medium text-amber-700
                            dark:text-amber-300
                          "
                        >
                          Fecha
                        </p>
                        <p
                          className="
                            mt-1 font-semibold text-gray-900
                            dark:text-white
                          "
                        >
                          {editablePagos[pendingRowForReceipt].fechaPrograma
                            ? fechaColombia(
                                editablePagos[pendingRowForReceipt]
                                  .fechaPrograma as string | Date,
                                {
                                  year: 'numeric',
                                  month: '2-digit',
                                  day: '2-digit',
                                }
                              )
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p
                          className="
                            text-xs font-medium text-amber-700
                            dark:text-amber-300
                          "
                        >
                          Monto
                        </p>
                        <p
                          className="
                            mt-1 font-semibold text-gray-900
                            dark:text-white
                          "
                        >
                          $
                          {Number(
                            editablePagos[pendingRowForReceipt].valor ?? 0
                          ).toLocaleString('es-CO', {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 0,
                          })}
                        </p>
                      </div>
                      {editablePagos[pendingRowForReceipt].metodo && (
                        <div className="col-span-2">
                          <p
                            className="
                              text-xs font-medium text-amber-700
                              dark:text-amber-300
                            "
                          >
                            Método de Pago
                          </p>
                          <p
                            className="
                              mt-1 font-semibold text-gray-900
                              dark:text-white
                            "
                          >
                            {editablePagos[pendingRowForReceipt].metodo}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

              {/* Mostrar archivo seleccionado */}
              {receiptUploadFile ? (
                <div
                  className="
                    mb-6 rounded-lg bg-green-50 p-4
                    dark:bg-green-900/30
                  "
                >
                  <div className="flex items-start justify-between">
                    <div className="flex flex-1 items-start gap-3">
                      <div className="mt-1 text-2xl">✅</div>
                      <div className="flex-1">
                        <p
                          className="
                            font-semibold break-all text-gray-900
                            dark:text-white
                          "
                        >
                          {receiptUploadFile.name}
                        </p>
                        <p
                          className="
                            mt-1 text-xs text-gray-600
                            dark:text-gray-400
                          "
                        >
                          {(receiptUploadFile.size / 1024).toFixed(2)} KB
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptUploadFile(null)}
                    className="
                      mt-3 w-full rounded bg-white px-3 py-2 text-xs
                      font-semibold text-gray-700 transition
                      hover:bg-gray-50
                      dark:bg-gray-700 dark:text-white
                      dark:hover:bg-gray-600
                    "
                  >
                    🔄 Cambiar archivo
                  </button>
                </div>
              ) : (
                /* Área de drag & drop */
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setReceiptUploadDragOver(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setReceiptUploadDragOver(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setReceiptUploadDragOver(false);
                    const files = e.dataTransfer?.files;
                    if (files && files.length > 0) {
                      setReceiptUploadFile(files[0]);
                    }
                  }}
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'application/pdf,image/*';
                    input.onchange = (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (file) setReceiptUploadFile(file);
                    };
                    input.click();
                  }}
                  className={`
                    relative mb-6 cursor-pointer rounded-lg border-2
                    border-dashed p-8 text-center transition-all
                    ${
                      receiptUploadDragOver
                        ? `
                          border-blue-500 bg-blue-50
                          dark:border-blue-400 dark:bg-blue-900/30
                        `
                        : `
                          border-gray-300 bg-gray-50
                          hover:border-gray-400
                          dark:border-gray-600 dark:bg-gray-900/50
                          dark:hover:border-gray-500
                        `
                    }
                  `}
                >
                  <div className="mb-3 text-5xl">📁</div>
                  <p
                    className="
                      mb-2 text-base font-semibold text-gray-900
                      dark:text-white
                    "
                  >
                    {receiptUploadDragOver
                      ? 'Suelta aquí'
                      : 'Arrastra o haz clic'}
                  </p>
                  <p
                    className="
                      mb-3 text-sm text-gray-600
                      dark:text-gray-400
                    "
                  >
                    {receiptUploadDragOver
                      ? 'El archivo se cargará'
                      : 'Para seleccionar PDF o imagen'}
                  </p>
                  <p
                    className="
                      text-xs text-gray-500
                      dark:text-gray-500
                    "
                  >
                    Máximo 10 MB • PDF, PNG, JPEG, JPG
                  </p>
                </div>
              )}

              {/* Botones */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowReceiptUploadModal(false);
                    setReceiptUploadFile(null);
                  }}
                  className="
                    flex-1 rounded-lg bg-gray-200 px-4 py-3 font-semibold
                    text-gray-900 transition
                    hover:bg-gray-300
                    dark:bg-gray-700 dark:text-white
                    dark:hover:bg-gray-600
                  "
                >
                  ✕ Cancelar
                </button>
                <button
                  onClick={async () => {
                    if (!receiptUploadFile || pendingRowForReceipt === null)
                      return;
                    // La cuota debe existir antes de subirle el comprobante.
                    if (!(await asegurarCuotaGuardada(pendingRowForReceipt)))
                      return;

                    try {
                      const fd = new FormData();
                      fd.append('userId', carteraUserId ?? '');
                      fd.append('programId', String(currentProgramId ?? ''));
                      fd.append('index', String(pendingRowForReceipt));
                      fd.append(
                        'receipt',
                        receiptUploadFile,
                        receiptUploadFile.name
                      );

                      const res = await fetch(
                        '/api/super-admin/enroll_user_program/programsUser/pagos',
                        { method: 'POST', body: fd }
                      );

                      const data: unknown = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        const msg = isErrorResponse(data)
                          ? data.error
                          : 'No se pudo subir el comprobante';
                        alert('❌ ' + msg);
                        return;
                      }

                      const pagosRefrescados = await fetchPagosUsuarioPrograma(
                        carteraUserId ?? '',
                        String(currentProgramId ?? '')
                      );
                      {
                        const base = mapPagosToEditable(pagosRefrescados);
                        setPagosBase(base);
                        setEditablePagos(base);
                      }
                      alert('✅ ¡Comprobante subido exitosamente!');

                      setShowReceiptUploadModal(false);
                      setReceiptUploadFile(null);
                      setPendingRowForReceipt(null);
                    } catch (err) {
                      console.error(err);
                      alert(
                        '❌ Error: ' +
                          (err instanceof Error
                            ? err.message
                            : 'No se pudo procesar')
                      );
                    }
                  }}
                  disabled={!receiptUploadFile}
                  className="
                    flex-1 rounded-lg bg-green-600 px-4 py-3 font-semibold
                    text-white transition
                    hover:bg-green-700
                    disabled:cursor-not-allowed disabled:bg-gray-400
                    dark:disabled:bg-gray-600
                  "
                >
                  {receiptUploadFile ? '✓ Enviar' : '⊙ Selecciona archivo'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ✅ MODAL: Drag & Drop para comprobantes de CARTERA */}
        {showCarteraReceiptUploadModal && (
          <div
            className="
              cartera-embed-visible fixed inset-0 z-50 flex items-center
              justify-center bg-black/80 p-4
            "
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <div
              className="
                w-full max-w-md animate-fade-in rounded-xl bg-white p-8
                shadow-2xl
                dark:bg-gray-800
              "
            >
              {/* Header */}
              <div className="mb-6">
                <h2
                  className="
                    text-2xl font-bold text-gray-900
                    dark:text-white
                  "
                >
                  💳 Comprobante Cartera
                </h2>
                <p
                  className="
                    mt-1 text-sm text-gray-600
                    dark:text-gray-400
                  "
                >
                  Sube el comprobante para marcar el estado como ACTIVO
                </p>
              </div>

              {/* Mostrar archivo seleccionado */}
              {carteraReceipt ? (
                <div
                  className="
                    mb-6 rounded-lg bg-green-50 p-4
                    dark:bg-green-900/30
                  "
                >
                  <div className="flex items-start justify-between">
                    <div className="flex flex-1 items-start gap-3">
                      <div className="mt-1 text-2xl">✅</div>
                      <div className="flex-1">
                        <p
                          className="
                            font-semibold break-all text-gray-900
                            dark:text-white
                          "
                        >
                          {carteraReceipt.name}
                        </p>
                        <p
                          className="
                            mt-1 text-xs text-gray-600
                            dark:text-gray-400
                          "
                        >
                          {(carteraReceipt.size / 1024).toFixed(2)} KB
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCarteraReceipt(null)}
                    className="
                      mt-3 w-full rounded bg-white px-3 py-2 text-xs
                      font-semibold text-gray-700 transition
                      hover:bg-gray-50
                      dark:bg-gray-700 dark:text-white
                      dark:hover:bg-gray-600
                    "
                  >
                    🔄 Cambiar archivo
                  </button>
                </div>
              ) : (
                /* Área de drag & drop */
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCarteraReceiptUploadDragOver(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCarteraReceiptUploadDragOver(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCarteraReceiptUploadDragOver(false);
                    const files = e.dataTransfer?.files;
                    if (files && files.length > 0) {
                      setCarteraReceipt(files[0]);
                    }
                  }}
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'application/pdf,image/*';
                    input.onchange = (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (file) setCarteraReceipt(file);
                    };
                    input.click();
                  }}
                  className={`
                    relative mb-6 cursor-pointer rounded-lg border-2
                    border-dashed p-8 text-center transition-all
                    ${
                      carteraReceiptUploadDragOver
                        ? `
                          border-blue-500 bg-blue-50
                          dark:border-blue-400 dark:bg-blue-900/30
                        `
                        : `
                          border-gray-300 bg-gray-50
                          hover:border-gray-400
                          dark:border-gray-600 dark:bg-gray-900/50
                          dark:hover:border-gray-500
                        `
                    }
                  `}
                >
                  <div className="mb-3 text-5xl">📁</div>
                  <p
                    className="
                      mb-2 text-base font-semibold text-gray-900
                      dark:text-white
                    "
                  >
                    {carteraReceiptUploadDragOver
                      ? 'Suelta aquí'
                      : 'Arrastra o haz clic'}
                  </p>
                  <p
                    className="
                      mb-3 text-sm text-gray-600
                      dark:text-gray-400
                    "
                  >
                    {carteraReceiptUploadDragOver
                      ? 'El archivo se cargará'
                      : 'Para seleccionar PDF o imagen'}
                  </p>
                  <p
                    className="
                      text-xs text-gray-500
                      dark:text-gray-500
                    "
                  >
                    Máximo 10 MB • PDF, PNG, JPEG, JPG
                  </p>
                </div>
              )}

              {/* Botones */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowCarteraReceiptUploadModal(false);
                    setCarteraReceipt(null);
                  }}
                  className="
                    flex-1 rounded-lg bg-gray-200 px-4 py-3 font-semibold
                    text-gray-900 transition
                    hover:bg-gray-300
                    dark:bg-gray-700 dark:text-white
                    dark:hover:bg-gray-600
                  "
                >
                  ✕ Cancelar
                </button>
                <button
                  onClick={async () => {
                    if (!carteraReceipt) return;

                    try {
                      const fd = new FormData();
                      fd.append('action', 'uploadCarteraReceipt');
                      fd.append('userId', carteraUserId ?? '');
                      fd.append('receipt', carteraReceipt, carteraReceipt.name);

                      const res = await fetch(
                        '/api/super-admin/enroll_user_program',
                        { method: 'POST', body: fd }
                      );

                      const data: unknown = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        const msg = isErrorResponse(data)
                          ? data.error
                          : 'No se pudo subir el comprobante';
                        alert('❌ ' + msg);
                        return;
                      }

                      setStudents((prev) =>
                        prev.map((s) =>
                          s.id === carteraUserId
                            ? { ...s, carteraStatus: 'activo' }
                            : s
                        )
                      );
                      alert(
                        '✅ ¡Comprobante subido! Estado marcado como ACTIVO'
                      );

                      setShowCarteraReceiptUploadModal(false);
                      setCarteraReceipt(null);
                      setShowCarteraModal(false);
                    } catch (err) {
                      console.error(err);
                      alert(
                        '❌ Error: ' +
                          (err instanceof Error
                            ? err.message
                            : 'No se pudo procesar')
                      );
                    }
                  }}
                  disabled={!carteraReceipt}
                  className="
                    flex-1 rounded-lg bg-green-600 px-4 py-3 font-semibold
                    text-white transition
                    hover:bg-green-700
                    disabled:cursor-not-allowed disabled:bg-gray-400
                    dark:disabled:bg-gray-600
                  "
                >
                  {carteraReceipt ? '✓ Enviar' : '⊙ Selecciona archivo'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showModal && (
          <div
            className="
              fixed inset-0 z-50 flex items-center justify-center bg-black/70
              p-4 backdrop-blur-sm
            "
          >
            <div
              className="
                animate-fadeIn w-full max-w-md scale-100 rounded-lg bg-gray-800
                p-6 shadow-xl transition-transform duration-300
              "
            >
              <h3 className="mb-4 text-center text-xl font-bold text-white">
                Matricular {selectedStudents.length} estudiante
                {selectedStudents.length !== 1 && 's'}
              </h3>

              {/* Lista de estudiantes seleccionados */}
              <div
                className="
                  mb-4 max-h-40 overflow-y-auto rounded-md border
                  border-gray-600 bg-gray-700 p-3 shadow-inner
                "
              >
                {students
                  .filter((s) => selectedStudents.includes(s.id))
                  .map((s) => (
                    <div
                      key={s.id}
                      className="
                        mb-2 rounded bg-gray-900 p-2 text-sm text-gray-200
                        shadow
                        hover:bg-gray-700
                      "
                    >
                      {s.name}
                    </div>
                  ))}
                {selectedStudents.length === 0 && (
                  <p className="text-center text-gray-400">
                    No hay estudiantes seleccionados
                  </p>
                )}
              </div>

              {/* Selector de cursos con búsqueda */}
              <div className="mb-4">
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Seleccionar Cursos
                </label>
                <input
                  type="text"
                  placeholder="Buscar curso..."
                  className="
                    mb-3 w-full rounded border border-gray-600 bg-gray-700 p-2
                    text-white placeholder-gray-400
                    focus:border-blue-500 focus:ring-2 focus:ring-blue-500
                  "
                  onChange={(e) => {
                    const term = normalizeFilterValue(e.target.value);
                    const filtered = availableCourses.filter((c) =>
                      normalizeFilterValue(c.title).includes(term)
                    );
                    setFilteredCourseResults(filtered);
                  }}
                />

                <div
                  className="
                    max-h-48 space-y-2 overflow-y-auto rounded border
                    border-gray-600 bg-gray-700 p-2 shadow-inner
                  "
                >
                  {(filteredCourseResults.length > 0
                    ? filteredCourseResults
                    : availableCourses
                  ).map((c) => {
                    const isSelected = selectedCourses.includes(c.id);
                    const instructorName =
                      c.instructorName ?? c.instructor ?? 'Sin instructor';
                    return (
                      <div
                        key={c.id}
                        onClick={() =>
                          setSelectedCourses((prev) =>
                            isSelected
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          )
                        }
                        className={`
                          flex cursor-pointer items-start justify-between
                          rounded px-3 py-2 transition
                          ${isSelected ? 'bg-blue-600 text-white' : 'text-gray-200 hover:bg-gray-600'}`}
                      >
                        <div className="flex-1">
                          <div>{c.title}</div>
                          <div className="mt-0.5 text-xs text-emerald-400">
                            👨‍🏫 {instructorName}
                          </div>
                        </div>
                        {isSelected && <span className="ml-2">✅</span>}
                      </div>
                    );
                  })}
                  {availableCourses.length === 0 && (
                    <p className="text-center text-gray-400">
                      No hay cursos disponibles
                    </p>
                  )}
                </div>
              </div>

              {/* Acciones */}
              <div
                className="
                  flex flex-col gap-3
                  sm:flex-row sm:justify-end
                "
              >
                <button
                  onClick={() => setShowModal(false)}
                  className="
                    w-full rounded bg-gray-600 px-4 py-2 text-white transition
                    hover:bg-gray-500
                    focus:ring-2 focus:ring-gray-400 focus:outline-none
                    sm:w-auto
                  "
                >
                  Cancelar
                </button>
                <button
                  disabled={selectedCourses.length === 0}
                  onClick={handleEnroll}
                  className={`
                    w-full rounded bg-blue-600 px-4 py-2 font-semibold
                    text-white transition
                    hover:bg-blue-700
                    focus:ring-2 focus:ring-blue-400 focus:outline-none
                    disabled:cursor-not-allowed disabled:opacity-50
                    sm:w-auto
                  `}
                >
                  Matricular
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {bulkSelectOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center"
          role="dialog"
          aria-modal="true"
        >
          {/* Fondo */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setBulkSelectOpen(false)}
          />

          {/* Caja */}
          <div
            className="
              relative mx-4 w-full max-w-md rounded-2xl border border-white/10
              bg-neutral-900 p-5 shadow-2xl
            "
          >
            <div className="mb-4">
              <h3 className="text-lg font-semibold">Seleccionar estudiantes</h3>
              <p className="mt-1 text-sm text-neutral-300">
                ¿Quieres seleccionar <strong>todos los filtrados</strong> o solo
                los <strong>visibles</strong>?
              </p>
            </div>

            {/* Resumen de cantidades */}
            <div className="mb-4 grid grid-cols-2 gap-2 text-xs text-neutral-300">
              <div className="rounded-lg border border-white/10 p-3">
                <div className="opacity-75">Visibles</div>
                <div className="text-base font-semibold">
                  {displayedStudents.length}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 p-3">
                <div className="opacity-75">Filtrados (total)</div>
                <div className="text-base font-semibold">
                  {sortedStudents.length}
                </div>
              </div>
            </div>

            {/* Botones */}
            <div
              className="
                flex flex-col gap-2
                sm:flex-row sm:justify-end
              "
            >
              <button
                type="button"
                onClick={() => setBulkSelectOpen(false)}
                className="
                  rounded-xl border border-white/15 px-4 py-2 text-sm
                  hover:bg-white/5
                "
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleBulkSelect('visible')}
                className="
                  rounded-xl bg-neutral-800 px-4 py-2 text-sm
                  hover:bg-neutral-700
                "
                title={`Seleccionar solo los visibles (${displayedStudents.length})`}
              >
                Solo visibles ({displayedStudents.length})
              </button>
              <button
                type="button"
                onClick={() => handleBulkSelect('all')}
                className="
                  rounded-xl bg-white px-4 py-2 text-sm font-semibold
                  text-neutral-900
                  hover:bg-white/90
                "
                title={`Seleccionar todos los filtrados (${sortedStudents.length})`}
              >
                Todos los filtrados ({sortedStudents.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Vista previa de comprobante */}
      {receiptPreview.open && receiptPreview.url && (
        <div
          className="
            fixed inset-0 z-[100] flex items-center justify-center bg-black/70
            p-4
          "
        >
          <div
            className="
              relative grid max-h-[90vh] w-full max-w-4xl
              grid-rows-[auto,1fr,auto] overflow-hidden rounded-xl bg-white
              shadow-2xl
              dark:bg-gray-900
            "
          >
            {/* Header */}
            <div
              className="
                flex items-center justify-between gap-3 border-b border-gray-200
                px-4 py-3
                dark:border-gray-700
              "
            >
              <h3
                className="
                  truncate text-sm font-semibold text-gray-900
                  dark:text-gray-100
                "
              >
                {receiptPreview.name ?? 'Comprobante'}
              </h3>
              <button
                onClick={closeReceiptPreview}
                className="
                  inline-flex items-center rounded-md p-1.5 text-gray-500
                  hover:bg-gray-100 hover:text-gray-800
                  dark:text-gray-300
                  dark:hover:bg-gray-800
                "
                aria-label="Cerrar"
                title="Cerrar"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Body (preview) */}
            <div className="min-h-[50vh] overflow-auto bg-gray-50 dark:bg-gray-950">
              {isPdfUrl(receiptPreview.url) ? (
                <iframe
                  src={receiptPreview.url}
                  className="h-[70vh] w-full"
                  title="Vista previa PDF"
                />
              ) : (
                // Si no es PDF, mostramos imagen. (Usamos <img> para evitar necesitar domain config de Next/Image)
                <div className="flex items-center justify-center p-3">
                  <Image
                    src={receiptPreview.url}
                    alt={receiptPreview.name ?? 'Comprobante'}
                    className="max-h-[70vh] max-w-full rounded-md shadow"
                    width={800}
                    height={600}
                    style={{ objectFit: 'contain' }}
                  />
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className="
                flex items-center justify-end gap-2 border-t border-gray-200
                px-4 py-3
                dark:border-gray-700
              "
            >
              <a
                href={receiptPreview.url}
                target="_blank"
                rel="noreferrer"
                className="
                  inline-flex items-center gap-1 rounded-md border
                  border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700
                  hover:bg-gray-50
                  dark:border-gray-600 dark:text-gray-200
                  dark:hover:bg-gray-800
                "
              >
                Abrir en pestaña
              </a>
              <a
                href={receiptPreview.url}
                download={receiptPreview.name ?? 'comprobante'}
                className="
                  inline-flex items-center gap-1 rounded-md bg-gray-900 px-3
                  py-1.5 text-xs font-semibold text-white
                  hover:bg-gray-800
                  dark:bg-gray-100 dark:text-gray-900
                  dark:hover:bg-white
                "
              >
                Descargar
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal Preview de Plantilla de WhatsApp - IGUAL QUE SUPER-ADMIN */}
      {showTemplatePreview && waSelectedTemplate !== '__TEXT_ONLY__' && (
        <div
          className="
            fixed inset-0 z-[9999] flex items-center justify-center bg-black/70
            p-4 backdrop-blur-sm
          "
        >
          <div
            className="
              w-full max-w-md rounded-lg bg-gray-900 p-6 text-white shadow-2xl
            "
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Preview de Plantilla</h3>
              <button
                onClick={() => setShowTemplatePreview(false)}
                className="
                  text-gray-400
                  hover:text-white
                "
              >
                <X size={24} />
              </button>
            </div>

            {/* Preview estilo WhatsApp */}
            {selectedWaTemplate && (
              <div className="space-y-4">
                {/* Simulación de chat WhatsApp */}
                <div className="overflow-hidden rounded-xl border border-gray-700">
                  <div className="flex items-center gap-3 bg-[#202C33] px-3 py-2">
                    <div
                      className="
                        flex size-8 items-center justify-center rounded-full
                        bg-[#00a884]/30 text-xs text-[#00a884]
                      "
                    >
                      WA
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-white">
                        Plantilla
                      </div>
                      <div className="text-xs text-gray-300">vista previa</div>
                    </div>
                    <div className="text-xl text-gray-300">⋮</div>
                  </div>

                  <div className="bg-[#0B141A] p-3">
                    <div
                      className="
                        ml-auto max-w-[85%] rounded-lg bg-[#005C4B] px-3 py-2
                        text-[14px] text-white shadow
                      "
                      style={{ borderTopRightRadius: 4 }}
                    >
                      <div className="break-words whitespace-pre-wrap">
                        {selectedWaTemplate.body}
                      </div>

                      <div
                        className="
                          mt-1 flex items-center justify-end gap-1 text-[11px]
                          text-gray-200/80
                        "
                      >
                        <span>
                          {new Date().toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span>✓✓</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Detalles de la plantilla */}
                <div className="space-y-2 border-t border-gray-700 pt-4">
                  <div>
                    <label className="text-xs font-semibold text-gray-400">
                      Nombre
                    </label>
                    <p className="text-white">
                      {selectedWaTemplate.label || selectedWaTemplate.name}
                    </p>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-400">
                      Idioma
                    </label>
                    <p className="text-white">
                      {selectedWaTemplate.language === 'es'
                        ? 'Español'
                        : 'Inglés'}
                    </p>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-400">
                      Estado
                    </label>
                    <p className="text-white">
                      {selectedWaTemplate.status ?? 'N/A'}
                    </p>
                  </div>

                  {selectedWaTemplate.example &&
                    selectedWaTemplate.example.length > 0 && (
                      <div>
                        <label className="text-xs font-semibold text-gray-400">
                          Ejemplos
                        </label>
                        <p className="text-xs text-gray-300">
                          {selectedWaTemplate.example.join(', ')}
                        </p>
                      </div>
                    )}
                </div>

                <button
                  onClick={() => setShowTemplatePreview(false)}
                  className="
                    w-full rounded bg-blue-600 px-4 py-2 font-semibold
                    transition
                    hover:bg-blue-700
                  "
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
