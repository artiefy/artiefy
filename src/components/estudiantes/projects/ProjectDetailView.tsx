'use client';

import { useEffect, useMemo, useState } from 'react';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { useUser } from '@clerk/nextjs';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  CircleCheckBig,
  ClipboardList,
  Clock,
  FileText,
  FolderOpen,
  GitBranch,
  Lightbulb,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Target,
  TriangleAlert,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSWRConfig } from 'swr';

import { ProjectRepositoryPanel } from '~/components/estudiantes/proyectos/ProjectRepositoryPanel';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/estudiantes/ui/tooltip';
import ModalIntegrantesProyectoInfo from '~/components/projects/Modals/ModalIntegrantesProyectoInfo';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '~/components/projects/ui/tabs';
import { useGenerateContent } from '~/hooks/useGenerateContent';
import { openAgentChatFor } from '~/lib/agents/agentChatBus';
import {
  buildActivityGreeting,
  howToActivityGreeting,
} from '~/lib/projects/coachGreetings';

import {
  type ProjectPlanActions,
  ProjectPlanBoard,
} from './plan/ProjectPlanBoard';
import { Progress } from './ui/progress';
import AddCustomSectionModal from './AddCustomSectionModal';
import AddSectionDropdown from './AddSectionDropdown';
import ProjectFeedbackThread from './ProjectFeedbackThread';
import ProjectFilesTab from './ProjectFilesTab';
import ProjectPostsTab from './ProjectPostsTab';

import type { ProjectFileGroup } from './ProjectFilesTab';
import type { Project } from '~/types/project';
import type { LucideIcon } from 'lucide-react';

const BACK_BUTTON_CLASS = `
  workspace-back-button liquid-glass inline-flex size-10 shrink-0 items-center
  justify-center rounded-full text-foreground transition-colors
  hover:bg-accent hover:text-accent-foreground
  focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none
`;

// Colors, shadows and the active state come from `.workspace-menu-item` in
// globals.css (raised pill per tab, solid cyan when selected).
const TAB_TRIGGER_CLASS = `
  workspace-menu-item relative h-8 flex-none gap-1.5 rounded-full px-3 py-1.5 text-xs
  font-medium whitespace-nowrap text-muted-foreground
  hover:text-foreground
  motion-reduce:transition-none
`;

const TAB_ICON_CLASS = 'size-3 shrink-0';

const COMING_SOON_LABEL = 'Próximamente: en desarrollo';

// Same pill as an inactive tab (`data-state="inactive"` picks up the
// `.workspace-menu-item` styles) but it never selects a panel.
const COMING_SOON_TAB_CLASS = `
  workspace-menu-item inline-flex h-8 flex-none cursor-not-allowed items-center
  justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium
  whitespace-nowrap text-muted-foreground
`;

/**
 * A section of the workspace menu that is still being built: it sits in the
 * tab row like any other section but has no panel behind it.
 */
function ComingSoonTab({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Tooltip>
      {/* The tooltip trigger owns `data-state`, so it wraps the tab instead of
          being the tab: the pill keeps `data-state="inactive"`. */}
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <button
            type="button"
            role="tab"
            aria-selected="false"
            aria-disabled="true"
            tabIndex={-1}
            data-state="inactive"
            className={COMING_SOON_TAB_CLASS}
          >
            <Icon className={TAB_ICON_CLASS} aria-hidden="true" />
            {label}
            <span className="sr-only">. {COMING_SOON_LABEL}</span>
          </button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{COMING_SOON_LABEL}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The workspace menu shows Entregas and Cronograma together under
 * "Actividades". In the default menu this renders its children as they are
 * (each one its own tab panel); in the workspace menu it is the shared panel.
 */
function ActivitiesPanelGroup({
  merged,
  children,
}: {
  merged: boolean;
  children: React.ReactNode;
}) {
  if (!merged) return children;
  return (
    <TabsContent value="activities" className="space-y-4">
      {children}
    </TabsContent>
  );
}

/** One section of the "Actividades" panel, or its own tab panel otherwise. */
function ActivitiesSectionPanel({
  merged,
  value,
  className,
  children,
}: {
  merged: boolean;
  value: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (merged) return <div className={className}>{children}</div>;
  return (
    <TabsContent value={value} className={className}>
      {children}
    </TabsContent>
  );
}

/** Last path segment of a file URL, for deliverables saved without a name. */
const getFileNameFromUrl = (url: string) => {
  const lastSegment = url.split(/[?#]/u)[0]?.split('/').pop() ?? '';
  try {
    return decodeURIComponent(lastSegment);
  } catch {
    return lastSegment;
  }
};

/** Today's date in Bogotá as a UTC-midnight Date, like the timeline dates. */
const getBogotaToday = () => {
  const key = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
  }).format(new Date());
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
};

interface ProjectDetailViewProps {
  project: Project;
  onEditSection?: (
    step: number,
    addedSections?: Record<string, { name: string; content: string }>
  ) => void;
  addedSections?: Record<string, { name: string; content: string }>;
  onAddedSectionsChange?: (
    sections: Record<string, { name: string; content: string }>
  ) => void;
  /**
   * Oculta el aviso de "viendo como visitante". Se usa cuando un
   * administrador o educador revisa el proyecto de un estudiante desde su
   * panel: ahí el aviso no aplica y solo estorba.
   */
  hideVisitorBanner?: boolean;
  /** Destination of the round back button next to the title. */
  backHref?: string;
  /** Back action when the detail is shown in place of a list. */
  onBack?: () => void;
  backLabel?: string;
  /**
   * `workspace` swaps the section menu for the one of the courseless project
   * workspace (Resumen, Actividades, Clientes, Repositorio, Archivos, Más).
   * Course projects keep the default menu.
   */
  sectionMenu?: 'default' | 'workspace';
}

export default function ProjectDetailView({
  project,
  onEditSection,
  addedSections: initialAddedSections = {},
  onAddedSectionsChange,
  hideVisitorBanner = false,
  backHref,
  onBack,
  backLabel = 'Volver a proyectos',
  sectionMenu = 'default',
}: ProjectDetailViewProps) {
  const isWorkspaceMenu = sectionMenu === 'workspace';
  const { mutate } = useSWRConfig();
  const totalSections = 7;
  const hasBasicInfo = Boolean(
    project.name?.trim() &&
    ((project.description ?? '').trim() || (project.planteamiento ?? '').trim())
  );
  const hasProblema = Boolean(project.planteamiento?.trim());
  const hasJustificacion = Boolean(project.justificacion?.trim());
  const hasProblemaJustificacion = hasProblema && hasJustificacion;
  const hasObjetivoGeneral = Boolean(project.objetivo_general?.trim());
  const hasRequisitos = (() => {
    if (!project.requirements) return false;
    try {
      const parsed = JSON.parse(project.requirements) as unknown;
      return Array.isArray(parsed) && parsed.some((item) => item?.trim?.());
    } catch {
      return false;
    }
  })();
  const hasDuracion = Boolean(project.fecha_inicio && project.fecha_fin);
  const hasObjetivosEspecificos =
    Array.isArray(project.objetivos_especificos) &&
    project.objetivos_especificos.length > 0;
  const hasCronograma = (() => {
    const objectives = project.objetivos_especificos ?? [];
    const objectiveActivities = objectives.flatMap(
      (obj) => obj.actividades ?? []
    );
    const activities = project.activities ?? [];
    return [...objectiveActivities, ...activities].some(
      (activity) => activity.startDate && activity.endDate
    );
  })();
  const completedSections = [
    hasBasicInfo,
    hasProblemaJustificacion,
    hasObjetivoGeneral,
    hasRequisitos,
    hasDuracion,
    hasObjetivosEspecificos,
    hasCronograma,
  ].filter(Boolean).length;
  const fallbackProgress = Math.round(
    (completedSections / totalSections) * 100
  );
  const progressPercentage =
    typeof project.progressPercentage === 'number'
      ? project.progressPercentage
      : fallbackProgress;
  const isProjectComplete = completedSections === totalSections;
  const { user, isLoaded: isUserLoaded } = useUser();
  const router = useRouter();
  const canEditProject = Boolean(
    user?.id && project.userId && user.id === project.userId
  );
  // Visitors only get the tab once there is a repository to browse.
  // Every project shows its repository tab; without a linked repository the
  // tab says so (or, for whoever can edit, offers to link one).
  const showRepositoryTab = true;

  // Estado para verificar si el usuario es invitado
  const [isInvited, setIsInvited] = useState(false);
  // Evita que el aviso de "solo lectura" parpadee mientras se resuelve la
  // consulta de invitación.
  const [isInviteChecked, setIsInviteChecked] = useState(false);

  // Verificar si el usuario actual es invitado al proyecto
  useEffect(() => {
    // Clerk reporta `user: undefined` en el primer render. Marcar la
    // verificación como terminada ahí dejaría el aviso de visitante encendido
    // mientras la consulta real todavía viaja, y a un colaborador invitado le
    // parpadearían los controles de entrega.
    if (!isUserLoaded) {
      setIsInviteChecked(false);
      return;
    }

    if (!user?.id || !project.id) {
      setIsInvited(false);
      setIsInviteChecked(true);
      return;
    }

    setIsInviteChecked(false);
    let isMounted = true;
    const checkIfInvited = async () => {
      try {
        const res = await fetch(
          `/api/projects/taken/check?userId=${user.id}&projectId=${project.id}`
        );
        if (!res.ok) {
          if (isMounted) setIsInvited(false);
          return;
        }
        const data: { taken: boolean; isInvited: boolean } = await res.json();
        if (isMounted) setIsInvited(data.isInvited);
      } catch {
        if (isMounted) setIsInvited(false);
      } finally {
        if (isMounted) setIsInviteChecked(true);
      }
    };
    void checkIfInvited();
    return () => {
      isMounted = false;
    };
  }, [isUserLoaded, user?.id, project.id]);

  const showEditControls = Boolean(
    canEditProject && onEditSection && !isInvited
  );

  // Permitir que usuarios invitados suban entregables pero no editen el proyecto
  const canUploadDeliverables = Boolean(canEditProject || isInvited);

  // A project created by Artie is worked by the person who created it: they
  // build each activity with the Coach and hand it in for review.
  const planActions: ProjectPlanActions | undefined =
    project.plan && canEditProject && !isInvited
      ? {
          onBuild: (activity) =>
            openAgentChatFor({
              scope: {
                kind: 'project',
                id: project.id,
                title: project.name,
                source: 'user',
              },
              greeting: buildActivityGreeting(
                activity,
                user?.firstName ?? null
              ),
            }),
          onHowTo: (activity) =>
            openAgentChatFor({
              scope: {
                kind: 'project',
                id: project.id,
                title: project.name,
                source: 'user',
              },
              greeting: howToActivityGreeting(activity),
            }),
          onDelivered: () => router.refresh(),
        }
      : undefined;

  // Visitante: ni dueño ni invitado. Ve el proyecto completo, pero sin
  // controles de edición ni de entrega (el servidor ya rechaza esas
  // peticiones; esto evita mostrar botones que siempre fallarían).
  const isReadOnlyViewer = Boolean(
    isUserLoaded && isInviteChecked && !canUploadDeliverables
  );

  const [timelineView, setTimelineView] = useState<
    'dias' | 'semanas' | 'meses'
  >('semanas');
  const [expandedObjectives, setExpandedObjectives] = useState<
    Record<number, boolean>
  >({});
  const [expandedActivities, setExpandedActivities] = useState<
    Record<number, boolean>
  >({});
  const [activityDescriptions, setActivityDescriptions] = useState<
    Record<number, string>
  >({});
  const [uploadingActivities, setUploadingActivities] = useState<
    Record<number, boolean>
  >({});
  const [uploadProgress, setUploadProgress] = useState<Record<number, number>>(
    {}
  );
  const [removingActivities, setRemovingActivities] = useState<
    Record<number, boolean>
  >({});
  const [savingDescriptions, setSavingDescriptions] = useState<
    Record<number, boolean>
  >({});
  const [editingDescriptions, setEditingDescriptions] = useState<
    Record<number, boolean>
  >({});
  const [deliverableOverrides, setDeliverableOverrides] = useState<
    Record<number, { url: string; name: string; submittedAt: string }>
  >({});
  const [activityLinkOverrides, setActivityLinkOverrides] = useState<
    Record<number, string | null>
  >({});
  const [editingActivityLinks, setEditingActivityLinks] = useState<
    Record<number, boolean>
  >({});
  const [activityLinkValues, setActivityLinkValues] = useState<
    Record<number, string>
  >({});
  const [savingActivityLinks, setSavingActivityLinks] = useState<
    Record<number, boolean>
  >({});
  const [addedSections, setAddedSectionsState] =
    useState<Record<string, { name: string; content: string }>>(
      initialAddedSections
    );
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [isAddingSectionLoading, setIsAddingSectionLoading] = useState(false);
  const [isDeletingSection, setIsDeletingSection] = useState<string | null>(
    null
  );
  const [pendingSection, setPendingSection] = useState<{
    id: string;
    name: string;
    isCustom: boolean;
  } | null>(null);
  const [expandedTextBlocks, setExpandedTextBlocks] = useState<
    Record<string, boolean>
  >({});
  const [collaboratorsCount, setCollaboratorsCount] = useState(0);
  const [collaboratorsLoading, setCollaboratorsLoading] = useState(false);
  const [showCollaboratorsModal, setShowCollaboratorsModal] = useState(false);

  const isActivityCompleted = (activity: {
    id?: number;
    deliverableUrl?: string | null;
    linkUrl?: string | null;
  }) => {
    const activityId =
      typeof activity.id === 'number' ? activity.id : undefined;
    const deliverableUrl = activityId
      ? deliverableOverrides[activityId]?.url
      : undefined;
    const linkUrl = activityId ? activityLinkOverrides[activityId] : undefined;

    return Boolean(
      (deliverableUrl ?? activity.deliverableUrl) ||
      (linkUrl ?? activity.linkUrl)
    );
  };

  const { generateContent } = useGenerateContent();

  // Sincronizar estado local con cambios de prop del padre
  useEffect(() => {
    console.log(
      `📋 ProjectDetailView: Sincronizando secciones desde prop:`,
      initialAddedSections
    );
    setAddedSectionsState(initialAddedSections);
  }, [initialAddedSections]);

  useEffect(() => {
    setActivityLinkOverrides({});
  }, [project?.id]);

  // Read the clock after mount: with Cache Components, reading the time during
  // a client render aborts prerendering.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    setToday(getBogotaToday());
  }, []);

  useEffect(() => {
    if (!project?.id) {
      setCollaboratorsCount(0);
      return;
    }
    let isMounted = true;
    const fetchCollaborators = async () => {
      setCollaboratorsLoading(true);
      try {
        const res = await fetch(
          `/api/projects/taken/list?projectId=${project.id}`
        );
        if (!res.ok) {
          if (isMounted) setCollaboratorsCount(0);
          return;
        }
        const data: unknown = await res.json();
        const count = Array.isArray(data) ? data.length : 0;
        if (isMounted) setCollaboratorsCount(count);
      } catch {
        if (isMounted) setCollaboratorsCount(0);
      } finally {
        if (isMounted) setCollaboratorsLoading(false);
      }
    };
    void fetchCollaborators();
    return () => {
      isMounted = false;
    };
  }, [project?.id]);

  const setAddedSections = (
    sections:
      | Record<string, { name: string; content: string }>
      | ((
          prev: Record<string, { name: string; content: string }>
        ) => Record<string, { name: string; content: string }>)
  ) => {
    const newSections =
      typeof sections === 'function' ? sections(addedSections) : sections;
    setAddedSectionsState(newSections);
    onAddedSectionsChange?.(newSections);
  };

  const proyectoInfo = useMemo(
    () => ({
      id: project.id,
      titulo: project.name ?? '',
      rama: project.categoryName ?? project.type_project ?? '',
      especialidades: project.objetivos_especificos?.length ?? 0,
      participacion: `${progressPercentage}%`,
    }),
    [
      project.id,
      project.name,
      project.categoryName,
      project.type_project,
      project.objetivos_especificos,
      progressPercentage,
    ]
  );

  const handleSectionSelect = async (sectionId: string, isCustom?: boolean) => {
    if (isCustom) {
      setPendingSection({ id: 'custom', name: '', isCustom: true });
      setShowAddCustomModal(true);
      return;
    }

    if (!addedSections[sectionId]) {
      setPendingSection({
        id: sectionId,
        name: getSectionLabel(sectionId),
        isCustom: false,
      });
      setShowAddCustomModal(true);
    }
  };

  const getSectionLabel = (sectionId: string): string => {
    const labels: Record<string, string> = {
      introduccion: 'Introducción',
      justificacion: 'Justificación',
      'marco-teorico': 'Marco Teórico',
      metodologia: 'Metodología',
      alcance: 'Alcance',
      equipo: 'Equipo',
    };
    return labels[sectionId] ?? sectionId;
  };

  const handleAddCustomSection = async (name: string, description: string) => {
    setIsAddingSectionLoading(true);
    try {
      const sectionId = pendingSection?.isCustom
        ? `custom-${Date.now()}`
        : (pendingSection?.id ?? `custom-${Date.now()}`);
      const sectionName = pendingSection?.isCustom
        ? name
        : (pendingSection?.name ?? name);
      const newSections = {
        ...addedSections,
        [sectionId]: { name: sectionName, content: description },
      };

      console.log(`📝 handleAddCustomSection: Guardando sección personalizada`);
      // Guardar en BD de forma silenciosa
      const response = await fetch('/api/project-sections-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          sections: newSections,
        }),
      });

      if (response.ok) {
        // Actualizar estado local solo si se guardó exitosamente
        setAddedSections(newSections);
        setShowAddCustomModal(false);
        setPendingSection(null);
        toast.success('Sección personalizada agregada correctamente');
        console.log(
          `✅ handleAddCustomSection: Sección personalizada guardada`
        );
      } else {
        const error = await response.json();
        console.error(`❌ handleAddCustomSection: ${error.error}`);
        toast.error(error.error || 'Error al agregar sección');
      }
    } catch (error) {
      console.error('❌ handleAddCustomSection: Error:', error);
      toast.error('Error al agregar sección');
    } finally {
      setIsAddingSectionLoading(false);
    }
  };

  const sectionContext = useMemo(() => {
    const parts = [
      project.name?.trim() ? `Título del proyecto: ${project.name.trim()}` : '',
      project.description?.trim()
        ? `Descripción del proyecto: ${project.description.trim()}`
        : project.planteamiento?.trim()
          ? `Descripción del proyecto: ${project.planteamiento.trim()}`
          : '',
      project.planteamiento?.trim()
        ? `Problema: ${project.planteamiento.trim()}`
        : '',
      project.justificacion?.trim()
        ? `Justificación: ${project.justificacion.trim()}`
        : '',
      project.objetivo_general?.trim()
        ? `Objetivo general: ${project.objetivo_general.trim()}`
        : '',
    ].filter(Boolean);

    const extraSections = Object.entries(addedSections)
      .map(([id, section]) => {
        const label = section.name?.trim() || id;
        const content = section.content?.trim() || '';
        if (!content) return `Sección ${label}: (sin contenido)`;
        return `Sección ${label}: ${content}`;
      })
      .filter(Boolean)
      .slice(0, 6);

    const context = [...parts, ...extraSections].join('\n');
    return context.length > 2000 ? context.slice(0, 2000) : context;
  }, [project, addedSections]);

  const handleGenerateSectionDescription = async (
    currentText: string,
    sectionTitleOverride: string
  ) => {
    if (!pendingSection) return null;
    const sectionTitle =
      sectionTitleOverride.trim() || pendingSection.name || 'Sección';
    const basePrompt = currentText.trim()
      ? `Mejora y reescribe el contenido de la sección "${sectionTitle}" manteniendo el significado.`
      : `Genera el contenido para la sección "${sectionTitle}" de un proyecto educativo.`;
    const prompt = `${basePrompt}\n\nContexto del proyecto:\n${sectionContext}\n\nResponde solo con el contenido de la sección.`;

    const result = await generateContent({
      type: 'descripcion',
      prompt,
      titulo: project.name ?? '',
      descripcion: project.description ?? project.planteamiento ?? '',
      existingText: currentText,
      sectionTitle,
      sectionsContext: sectionContext,
    });

    return result;
  };

  const handleDeleteSection = async (sectionId: string) => {
    try {
      setIsDeletingSection(sectionId);
      console.log(`🗑️ Eliminando sección: ${sectionId}`);

      const response = await fetch('/api/project-sections-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          sectionId,
        }),
      });

      if (response.ok) {
        // Eliminar del estado local
        setAddedSections((prev) => {
          const newSections = { ...prev };
          delete newSections[sectionId];
          return newSections;
        });
        toast.success('Sección eliminada correctamente');
        console.log(`✅ Sección eliminada: ${sectionId}`);
      } else {
        const error = await response.json();
        console.error(`❌ Error al eliminar: ${error.error}`);
        toast.error(error.error || 'Error al eliminar sección');
      }
    } catch (error) {
      console.error('❌ Error al eliminar sección:', error);
      toast.error('Error al eliminar sección');
    } finally {
      setIsDeletingSection(null);
    }
  };

  const normalizeActivityId = (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      const parsed = Number(value.trim());
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const orderActivities = <T extends { id?: unknown }>(list: T[]) =>
    list
      .map((item, index) => ({
        item,
        index,
        id: normalizeActivityId(item.id),
      }))
      .sort((a, b) => {
        if (a.id == null && b.id == null) return a.index - b.index;
        if (a.id == null) return 1;
        if (b.id == null) return -1;
        return a.id - b.id;
      })
      .map(({ item }) => item);

  const toggleObjective = (objectiveId: number) => {
    setExpandedObjectives((prev) => ({
      ...prev,
      [objectiveId]: !prev[objectiveId],
    }));
  };

  const fetchDeliverable = async (activityId: number) => {
    const res = await fetch(
      `/api/projects/activities/${activityId}/deliverable`
    );
    if (!res.ok) return;
    const data = (await res.json()) as {
      success?: boolean;
      data?: {
        deliverableUrl?: string | null;
        deliverableName?: string | null;
        deliverableDescription?: string | null;
        deliverableSubmittedAt?: string | null;
      };
    };

    if (data?.data?.deliverableDescription) {
      setActivityDescriptions((prev) => ({
        ...prev,
        [activityId]: data.data?.deliverableDescription ?? '',
      }));
    }

    if (data?.data?.deliverableUrl) {
      setDeliverableOverrides((prev) => ({
        ...prev,
        [activityId]: {
          url: data.data?.deliverableUrl ?? '',
          name: data.data?.deliverableName ?? '',
          submittedAt: data.data?.deliverableSubmittedAt ?? '',
        },
      }));
    } else {
      setDeliverableOverrides((prev) => ({
        ...prev,
        [activityId]: { url: '', name: '', submittedAt: '' },
      }));
    }
  };

  const toggleActivity = (activityKey: number, activityId?: number) => {
    setExpandedActivities((prev) => ({
      ...prev,
      [activityKey]: !prev[activityKey],
    }));

    if (activityId && !expandedActivities[activityKey]) {
      void fetchDeliverable(activityId);
    }
  };

  const handleDeliverableUpload = async (
    activityId: number,
    file: File,
    description: string
  ) => {
    try {
      setUploadingActivities((prev) => ({ ...prev, [activityId]: true }));
      setUploadProgress((prev) => ({ ...prev, [activityId]: 0 }));

      const res = await fetch(
        `/api/projects/activities/${activityId}/deliverable`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            contentType: file.type || 'application/octet-stream',
            description,
          }),
        }
      );

      if (!res.ok) {
        throw new Error('No se pudo subir el entregable');
      }

      const data = (await res.json()) as {
        url: string;
        fields: Record<string, string>;
        fileUrl: string;
        key: string;
        submittedAt?: string;
      };

      // Usar XMLHttpRequest para seguimiento de progreso
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) {
            const percentComplete = Math.round(
              (event.loaded / event.total) * 100
            );
            setUploadProgress((prev) => ({
              ...prev,
              [activityId]: percentComplete,
            }));
          }
        });

        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error('Error al subir el archivo a S3'));
          }
        });

        xhr.addEventListener('error', () => {
          reject(new Error('Error al subir el archivo a S3'));
        });

        xhr.open('POST', data.url);

        const formData = new FormData();
        Object.entries(data.fields).forEach(([field, value]) => {
          formData.append(field, value);
        });
        formData.append('file', file);

        xhr.send(formData);
      });

      setDeliverableOverrides((prev) => ({
        ...prev,
        [activityId]: {
          url: data.fileUrl,
          name: file.name,
          submittedAt: data.submittedAt ?? new Date().toISOString(),
        },
      }));
    } catch (error) {
      console.error('Error al subir entregable:', error);
    } finally {
      setUploadingActivities((prev) => ({ ...prev, [activityId]: false }));
      setUploadProgress((prev) => {
        const newProgress = { ...prev };
        delete newProgress[activityId];
        return newProgress;
      });
    }
  };

  const handleDescriptionSave = async (
    activityId: number,
    description: string
  ) => {
    try {
      setSavingDescriptions((prev) => ({ ...prev, [activityId]: true }));

      const res = await fetch(
        `/api/projects/activities/${activityId}/deliverable`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description }),
        }
      );

      if (!res.ok) {
        throw new Error('No se pudo guardar la descripción');
      }

      setActivityDescriptions((prev) => ({
        ...prev,
        [activityId]: description,
      }));
      return true;
    } catch (error) {
      console.error('Error al guardar descripción:', error);
      return false;
    } finally {
      setSavingDescriptions((prev) => ({ ...prev, [activityId]: false }));
    }
  };

  const handleDeliverableRemove = async (activityId: number) => {
    try {
      setRemovingActivities((prev) => ({ ...prev, [activityId]: true }));

      const res = await fetch(
        `/api/projects/activities/${activityId}/deliverable`,
        { method: 'DELETE' }
      );

      if (!res.ok) {
        throw new Error('No se pudo eliminar el entregable');
      }

      setDeliverableOverrides((prev) => ({
        ...prev,
        [activityId]: { url: '', name: '', submittedAt: '' },
      }));
    } catch (error) {
      console.error('Error al eliminar entregable:', error);
    } finally {
      setRemovingActivities((prev) => ({ ...prev, [activityId]: false }));
    }
  };

  const handleSaveActivityLink = async (activityId: number) => {
    try {
      setSavingActivityLinks((prev) => ({ ...prev, [activityId]: true }));
      const linkUrl = activityLinkValues[activityId] || null;

      const res = await fetch(`/api/projects/activities/${activityId}/link`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ linkUrl }),
      });

      if (!res.ok) {
        throw new Error('No se pudo guardar el link');
      }

      // Guardar en overrides para actualización inmediata
      // Usar '__CLEARED__' si es vacío para diferenciarlo de undefined
      setActivityLinkOverrides((prev) => ({
        ...prev,
        [activityId]: linkUrl === null ? '__CLEARED__' : linkUrl,
      }));

      setActivityLinkValues((prev) => {
        const updated = { ...prev };
        delete updated[activityId];
        return updated;
      });

      void mutate(`/api/projects/${project.id}?details=true`);

      setEditingActivityLinks((prev) => ({ ...prev, [activityId]: false }));
      toast.success('Link guardado correctamente');
    } catch (error) {
      console.error('Error al guardar link:', error);
      toast.error('Error al guardar el link');
    } finally {
      setSavingActivityLinks((prev) => ({ ...prev, [activityId]: false }));
    }
  };

  const getResolvedActivityLinkUrl = (
    activityId: number | null | undefined,
    originalLinkUrl: string | null | undefined
  ): string | null => {
    if (!activityId) return originalLinkUrl ?? null;
    const override = activityLinkOverrides[activityId];
    if (override === '__CLEARED__') return null;
    return override ?? originalLinkUrl ?? null;
  };

  const parseDateForDisplay = (dateString: string) => {
    if (!dateString) return null;
    const datePart = dateString.slice(0, 10);
    const dateOnlyMatch = /^\d{4}-\d{2}-\d{2}$/u.test(datePart);
    if (!dateOnlyMatch) return null;
    const [year, month, day] = datePart.split('-').map((part) => Number(part));
    if (!year || !month || !day) return null;
    return new Date(Date.UTC(year, month - 1, day, 12));
  };

  const formatDate = (dateString: string) => {
    const parsed = parseDateForDisplay(dateString);
    if (!parsed) return '';
    return parsed.toLocaleDateString('es-CO', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Bogota',
    });
  };

  const formatActivityDate = (dateString: string) => {
    const parsed = parseDateForDisplay(dateString);
    if (!parsed) return '';
    const day = parsed.toLocaleDateString('es-CO', {
      day: 'numeric',
      timeZone: 'America/Bogota',
    });
    const month = parsed
      .toLocaleDateString('es-CO', {
        month: 'short',
        timeZone: 'America/Bogota',
      })
      .replace('.', '')
      .toLowerCase();
    const year = parsed.toLocaleDateString('es-CO', {
      year: '2-digit',
      timeZone: 'America/Bogota',
    });
    return `${day} de ${month}, ${year}`;
  };

  const formatDateTime = (dateString?: string | null) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleString('es-CO', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Bogota',
    });
  };

  const splitIntoParagraphs = (value: string) => {
    const normalized = value.replace(/\r\n/g, '\n').trim();
    if (!normalized) return [];
    return normalized
      .split(/\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  };

  const renderLimitedText = (
    text: string,
    key: string,
    className = 'text-muted-foreground'
  ) => {
    const paragraphs = splitIntoParagraphs(text);
    if (paragraphs.length === 0) return null;
    const isExpanded = expandedTextBlocks[key] ?? false;
    const isLongText =
      paragraphs.length > 3 ||
      paragraphs.join(' ').length > 400 ||
      text.length > 400;
    let visibleParagraphs = paragraphs;

    if (!isExpanded) {
      if (paragraphs.length > 3) {
        visibleParagraphs = paragraphs.slice(0, 3);
      } else if (isLongText) {
        const first = paragraphs[0] ?? '';
        const truncated =
          first.length > 400 ? `${first.slice(0, 400).trim()}…` : first;
        visibleParagraphs = [truncated];
      }
    }

    return (
      <div className="space-y-3">
        {visibleParagraphs.map((paragraph, index) => (
          <p
            key={`${key}-${index}`}
            className={`
              leading-relaxed
              ${className}
            `}
          >
            {paragraph}
          </p>
        ))}
        {isLongText && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setExpandedTextBlocks((prev) => ({
                  ...prev,
                  [key]: !prev[key],
                }))
              }
              className="
                inline-flex items-center text-xs font-semibold
                text-muted-foreground
                hover:text-purple-400 hover:underline
              "
            >
              {isExpanded ? 'Ver menos' : 'Ver más'}
            </button>
          </div>
        )}
      </div>
    );
  };

  const parseTimelineDate = (value?: string | null) => {
    if (!value) return null;
    const [datePart] = value.split(/[T ]/u);
    if (!datePart) return null;
    const [year, month, day] = datePart.split('-').map((part) => Number(part));
    if (!year || !month || !day) return null;
    return new Date(Date.UTC(year, month - 1, day));
  };

  const formatShortDate = (date: Date) =>
    date.toLocaleDateString('es-CO', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  const formatMonthLabel = (date: Date) =>
    date.toLocaleDateString('es-CO', { month: 'short', timeZone: 'UTC' });

  const addDaysUTC = (date: Date, days: number) =>
    new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + days
      )
    );

  const getTimelineColumns = (
    startDate: Date | null,
    endDate: Date | null,
    view: 'dias' | 'semanas' | 'meses'
  ) => {
    if (!startDate || !endDate)
      return [] as Array<{
        label: string;
        sublabel: string;
      }>;

    const msPerDay = 1000 * 60 * 60 * 24;
    const toUTCStart = (date: Date) =>
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    const totalDays =
      Math.max(
        0,
        Math.floor((toUTCStart(endDate) - toUTCStart(startDate)) / msPerDay)
      ) + 1;

    if (view === 'dias') {
      return Array.from({ length: totalDays }, (_, index) => {
        const date = addDaysUTC(startDate, index);
        return {
          label: `Dia ${index + 1}`,
          sublabel: formatShortDate(date),
        };
      });
    }

    if (view === 'semanas') {
      const totalWeeks = Math.ceil(totalDays / 7);
      return Array.from({ length: totalWeeks }, (_, index) => {
        const date = addDaysUTC(startDate, index * 7);
        return {
          label: `Sem ${index + 1}`,
          sublabel: formatShortDate(date),
        };
      });
    }

    const columns: Array<{ label: string; sublabel: string }> = [];
    const cursor = new Date(
      Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1)
    );
    const endCursor = new Date(
      Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1)
    );
    while (cursor <= endCursor) {
      columns.push({
        label: formatMonthLabel(cursor),
        sublabel: cursor.getFullYear().toString(),
      });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return columns;
  };

  const getTimelineRows = () => {
    const rows: Array<{
      id?: number;
      key: string;
      title: string;
      startDate: Date | null;
      endDate: Date | null;
      deliverableUrl?: string | null;
      linkUrl?: string | null;
    }> = [];

    const objectiveActivities = new Set<number>();

    (project.objetivos_especificos ?? []).forEach((objective, objIndex) => {
      (objective.actividades ?? []).forEach((activity, actIndex) => {
        if (typeof activity.id === 'number') {
          objectiveActivities.add(activity.id);
        }
        rows.push({
          id: typeof activity.id === 'number' ? activity.id : undefined,
          key: `${objIndex + 1}.${actIndex + 1}`,
          title: activity.descripcion || 'Actividad sin título',
          startDate: parseTimelineDate(activity.startDate),
          endDate: parseTimelineDate(activity.endDate),
          deliverableUrl:
            typeof activity.id === 'number'
              ? (deliverableOverrides[activity.id]?.url ??
                activity.deliverableUrl ??
                null)
              : (activity.deliverableUrl ?? null),
          linkUrl:
            typeof activity.id === 'number'
              ? (activityLinkOverrides[activity.id] ?? activity.linkUrl ?? null)
              : (activity.linkUrl ?? null),
        });
      });
    });

    const extras = project.activities ?? [];
    extras.forEach((activity, index) => {
      if (
        typeof activity.id === 'number' &&
        objectiveActivities.has(activity.id)
      ) {
        return;
      }
      rows.push({
        id: typeof activity.id === 'number' ? activity.id : undefined,
        key: `A${index + 1}`,
        title: activity.descripcion || 'Actividad sin título',
        startDate: parseTimelineDate(activity.startDate),
        endDate: parseTimelineDate(activity.endDate),
        deliverableUrl:
          typeof activity.id === 'number'
            ? (deliverableOverrides[activity.id]?.url ??
              activity.deliverableUrl ??
              null)
            : (activity.deliverableUrl ?? null),
        linkUrl:
          typeof activity.id === 'number'
            ? getResolvedActivityLinkUrl(activity.id, activity.linkUrl)
            : (activity.linkUrl ?? null),
      });
    });

    return rows
      .map((row, index) => ({ ...row, orderIndex: index }))
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(({ orderIndex, ...row }) => row);
  };

  // "Archivos" tab: the same deliverables Entregas lists (objective
  // activities, with this session's uploads and removals applied), grouped
  // under the activity they were uploaded to.
  const getProjectFileGroups = (): ProjectFileGroup[] =>
    (project.objetivos_especificos ?? []).flatMap((objetivo) =>
      orderActivities(objetivo.actividades ?? []).flatMap(
        (actividad, actIdx) => {
          const activityId = normalizeActivityId(actividad.id);
          const override = activityId
            ? deliverableOverrides[activityId]
            : undefined;
          const url = override?.url ?? actividad.deliverableUrl ?? '';
          if (!url) return [];

          const name =
            override?.name ||
            actividad.deliverableName ||
            getFileNameFromUrl(url) ||
            'Archivo';
          const submittedAt =
            override?.submittedAt || actividad.deliverableSubmittedAt;
          const key = `${objetivo.id}-${activityId ?? `i${actIdx}`}`;

          return [
            {
              key,
              activityTitle: actividad.descripcion || 'Actividad sin título',
              files: [
                {
                  key: `${key}-file`,
                  name,
                  url,
                  submittedLabel: formatDateTime(submittedAt),
                },
              ],
            },
          ];
        }
      )
    );

  // Weekly goal: share of scheduled activities whose end date falls on or
  // before the end of the current week (Monday–Sunday, Bogotá time), i.e. the
  // work that should be finished by this week. Null without dated activities.
  const weeklyGoal = (() => {
    if (!today) return null;
    const scheduled = getTimelineRows().filter(
      (row) => row.startDate && row.endDate
    );
    if (scheduled.length === 0) return null;
    const daysToSunday = (7 - today.getUTCDay()) % 7;
    const weekEnd = addDaysUTC(today, daysToSunday);
    const dueByWeekEnd = scheduled.filter(
      (row) => row.endDate && row.endDate <= weekEnd
    ).length;
    return Math.round((dueByWeekEnd / scheduled.length) * 100);
  })();
  const progressChipLabel =
    weeklyGoal === null
      ? `Progreso del proyecto: ${progressPercentage}%`
      : `Progreso del proyecto: ${progressPercentage}%. Meta de la semana: ${weeklyGoal}%`;

  // Proyecto iniciado: al menos un campo está lleno
  return (
    <section className="space-y-6">
      {isReadOnlyViewer && !hideVisitorBanner ? (
        <div
          className="
            flex items-start gap-2 rounded-xl border border-amber-500/30
            bg-amber-500/10 p-3 text-sm text-amber-200
          "
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p>
            Estás viendo este proyecto como visitante: puedes leer su contenido,
            pero no editarlo ni subir entregables.
          </p>
        </div>
      ) : null}

      {/* Título: sin tarjeta de encabezado, el menú queda justo debajo */}
      <div className="flex items-center gap-3">
        {backHref || onBack ? (
          backHref ? (
            <Link
              href={backHref}
              aria-label={backLabel}
              title={backLabel}
              className={BACK_BUTTON_CLASS}
            >
              <ArrowLeft className="size-4" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              title={backLabel}
              className={BACK_BUTTON_CLASS}
            >
              <ArrowLeft className="size-4" />
            </button>
          )
        ) : null}
        <h1
          className="
            min-w-0 text-lg font-semibold break-words text-foreground
            md:text-xl
          "
        >
          {project.name}
        </h1>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <div className="workspace-section-navigation sticky z-30 w-fit max-w-full">
          <div className="workspace-menu-shell flex items-center gap-1 overflow-x-auto p-1">
            <TabsList
              aria-label="Secciones del proyecto"
              className="
                workspace-menu flex h-auto w-max items-center justify-start
                gap-1 rounded-full bg-transparent p-0 text-muted-foreground
              "
            >
              {isWorkspaceMenu ? (
                <>
                  <TabsTrigger value="overview" className={TAB_TRIGGER_CLASS}>
                    <FileText className={TAB_ICON_CLASS} aria-hidden="true" />
                    Resumen
                  </TabsTrigger>
                  <TabsTrigger value="activities" className={TAB_TRIGGER_CLASS}>
                    <ListChecks className={TAB_ICON_CLASS} aria-hidden="true" />
                    Actividades
                  </TabsTrigger>
                  <ComingSoonTab icon={Users} label="Clientes" />
                  <TabsTrigger value="repository" className={TAB_TRIGGER_CLASS}>
                    <GitBranch className={TAB_ICON_CLASS} aria-hidden="true" />
                    Repositorio
                  </TabsTrigger>
                  <TabsTrigger value="files" className={TAB_TRIGGER_CLASS}>
                    <FolderOpen className={TAB_ICON_CLASS} aria-hidden="true" />
                    Archivos
                  </TabsTrigger>
                  <ComingSoonTab icon={Plus} label="Más" />
                </>
              ) : (
                <>
                  <TabsTrigger value="overview" className={TAB_TRIGGER_CLASS}>
                    <FileText className={TAB_ICON_CLASS} aria-hidden="true" />
                    Resumen
                  </TabsTrigger>
                  <TabsTrigger
                    value="submissions"
                    className={TAB_TRIGGER_CLASS}
                  >
                    <Upload className={TAB_ICON_CLASS} aria-hidden="true" />
                    Entregas
                  </TabsTrigger>
                  <TabsTrigger value="feedback" className={TAB_TRIGGER_CLASS}>
                    <MessageSquare
                      className={TAB_ICON_CLASS}
                      aria-hidden="true"
                    />
                    Retroalimentación
                  </TabsTrigger>
                  <TabsTrigger value="timeline" className={TAB_TRIGGER_CLASS}>
                    <Calendar className={TAB_ICON_CLASS} aria-hidden="true" />
                    Cronograma
                  </TabsTrigger>
                  <TabsTrigger value="posts" className={TAB_TRIGGER_CLASS}>
                    <Zap className={TAB_ICON_CLASS} aria-hidden="true" />
                    Posts
                  </TabsTrigger>
                  {showRepositoryTab && (
                    <TabsTrigger
                      value="repository"
                      className={TAB_TRIGGER_CLASS}
                    >
                      <GitBranch
                        className={TAB_ICON_CLASS}
                        aria-hidden="true"
                      />
                      Repositorio
                    </TabsTrigger>
                  )}
                </>
              )}
            </TabsList>
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  role="status"
                  aria-label={progressChipLabel}
                  className="
                    workspace-progress-chip flex h-8 shrink-0 items-center
                    gap-2 rounded-full px-3
                  "
                >
                  <span className="text-xs font-semibold text-foreground tabular-nums">
                    {progressPercentage}%
                  </span>
                  <span className="relative block h-1 w-14 overflow-visible rounded-full bg-background/60">
                    <span
                      className="
                        absolute inset-y-0 left-0 rounded-full bg-[#22c4d3]
                        transition-[width] duration-700 ease-out
                        motion-reduce:transition-none
                      "
                      style={{ width: `${progressPercentage}%` }}
                    />
                    {weeklyGoal !== null ? (
                      <span
                        className="
                          absolute -inset-y-1 w-[2px] -translate-x-1/2
                          rounded-full bg-amber-400
                        "
                        style={{ left: `${weeklyGoal}%` }}
                      />
                    ) : null}
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent>
                {weeklyGoal === null
                  ? 'Sin actividades con fechas para calcular la meta de la semana'
                  : `Meta de la semana: ${weeklyGoal}%`}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        <TabsContent value="overview" className="space-y-4">
          {/* Estado y progreso del proyecto */}
          <div
            className="
              rounded-xl border border-border/50 bg-card/50 p-4
              sm:p-6
            "
          >
            <div
              className="
                mb-6 flex flex-col gap-4
                md:flex-row md:items-start md:justify-between
              "
            >
              <div className="flex-1">
                {/* Badges de Estado, Tipo y Categoría */}
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {/* Badge de Estado */}
                  {isProjectComplete ? (
                    <div
                      className="
                        inline-flex items-center rounded-full border
                        border-green-500/30 bg-green-500/20 px-2.5 py-0.5 text-xs
                        font-semibold text-green-400 transition-colors
                        hover:bg-primary/80
                        focus:ring-2 focus:ring-ring focus:ring-offset-2
                        focus:outline-none
                      "
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="mr-1 size-3"
                      >
                        <circle cx="12" cy="12" r="10"></circle>
                        <path d="m9 12 2 2 4-4"></path>
                      </svg>
                      Completado
                    </div>
                  ) : (
                    <div
                      className="
                        inline-flex items-center rounded-full border
                        border-blue-500/30 bg-blue-500/20 px-2.5 py-0.5 text-xs
                        font-semibold text-blue-400 transition-colors
                        focus:ring-2 focus:ring-ring focus:ring-offset-2
                        focus:outline-none
                      "
                    >
                      <Clock className="mr-1 size-3" />
                      En progreso
                    </div>
                  )}
                  {/* Badge de Tipo de Proyecto */}
                  <div
                    className="
                      inline-flex items-center rounded-full border px-2.5 py-0.5
                      text-xs font-semibold text-foreground transition-colors
                      focus:ring-2 focus:ring-ring focus:ring-offset-2
                      focus:outline-none
                    "
                  >
                    {project.type_project}
                  </div>
                  {/* Badge de Categoría */}
                  {project.categoryName && (
                    <div
                      className="
                        inline-flex items-center rounded-full border px-2.5 py-0.5
                        text-xs font-semibold text-foreground transition-colors
                        focus:ring-2 focus:ring-ring focus:ring-offset-2
                        focus:outline-none
                      "
                    >
                      {project.categoryName}
                    </div>
                  )}
                </div>

                {/* Colaboradores */}
                <div
                  className="
                    mb-2 flex items-center gap-1.5 text-sm text-muted-foreground
                  "
                >
                  <Users className="size-4" />
                  <span>
                    {collaboratorsLoading
                      ? '... colaboradores'
                      : `${collaboratorsCount} colaboradores`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCollaboratorsModal(true)}
                    className="
                      inline-flex h-7 items-center justify-center rounded-md px-2
                      text-xs font-semibold text-muted-foreground transition-colors
                      hover:bg-accent hover:text-black
                      focus-visible:ring-2 focus-visible:ring-ring
                      focus-visible:ring-offset-2 focus-visible:outline-none
                    "
                  >
                    Ver
                  </button>
                  {showEditControls && (
                    <button
                      type="button"
                      onClick={() => onEditSection?.(1, addedSections)}
                      className="
                        ml-auto inline-flex h-8 items-center justify-center gap-2
                        rounded-md px-3 text-xs font-semibold text-muted-foreground
                        transition-colors
                        hover:bg-accent hover:text-black
                        focus-visible:ring-2 focus-visible:ring-ring
                        focus-visible:ring-offset-2 focus-visible:outline-none
                        disabled:pointer-events-none disabled:opacity-50
                        sm:hidden
                      "
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  )}
                </div>
                <div
                  className="
                    mb-3 flex items-center gap-2 text-sm text-muted-foreground
                  "
                >
                  <Calendar className="size-4" />
                  <span>Entrega: {formatDate(project.createdAt)}</span>
                </div>

                {project.description?.trim() ? (
                  renderLimitedText(
                    project.description,
                    'project-description',
                    'text-muted-foreground'
                  )
                ) : (
                  <p className="text-muted-foreground">
                    No hay descripcion definida aun.
                  </p>
                )}
              </div>
              <div
                className="
                  flex w-full shrink-0 flex-col items-start gap-2
                  sm:w-auto sm:items-end
                "
              >
                {showEditControls && (
                  <button
                    type="button"
                    onClick={() => onEditSection?.(1, addedSections)}
                    className="
                      hidden h-8 items-center justify-center gap-2 rounded-md px-3
                      text-xs font-semibold text-muted-foreground transition-colors
                      hover:bg-accent hover:text-black
                      focus-visible:ring-2 focus-visible:ring-ring
                      focus-visible:ring-offset-2 focus-visible:outline-none
                      disabled:pointer-events-none disabled:opacity-50
                      sm:inline-flex
                    "
                  >
                    <Pencil className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Barra de progreso */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  Progreso del proyecto
                </span>
                <span className="font-medium" style={{ color: '#22c4d3' }}>
                  {progressPercentage}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercentage}
                className="relative h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: '#1a2333' }}
              >
                <div
                  className="h-full flex-1 transition-all"
                  style={{
                    width: `${progressPercentage}%`,
                    backgroundColor: '#22c4d3',
                  }}
                />
              </div>
            </div>
          </div>
          {/* Botón Agregar Sección */}
          <div className="flex justify-end">
            {showEditControls && (
              <AddSectionDropdown
                addedSections={Object.keys(addedSections)}
                onSectionSelect={handleSectionSelect}
              />
            )}
          </div>

          {/* Problema */}
          <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="
                    flex size-8 items-center justify-center rounded-lg
                    bg-red-500/20
                  "
                >
                  <TriangleAlert className="size-4 text-red-400" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Problema
                </h3>
              </div>
              {showEditControls && (
                <button
                  type="button"
                  onClick={() => onEditSection?.(2, addedSections)}
                  className="
                    inline-flex size-8 items-center justify-center gap-2
                    rounded-md text-sm font-medium text-muted-foreground
                    transition-colors
                    hover:bg-accent hover:text-black
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                    disabled:pointer-events-none disabled:opacity-50
                    [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0
                  "
                >
                  <Pencil className="size-4" />
                </button>
              )}
            </div>
            {project.planteamiento && project.planteamiento.trim() !== '' ? (
              renderLimitedText(
                project.planteamiento,
                'project-planteamiento',
                'text-muted-foreground'
              )
            ) : (
              <p className="text-muted-foreground">
                No hay problema definido aún.
              </p>
            )}
          </div>

          {/* Justificación - Solo si existe */}
          {(project.justificacion || addedSections['justificacion']) && (
            <div
              className="
                rounded-xl border border-border/50 bg-card/50 p-4
                sm:p-5
              "
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="
                      flex size-8 items-center justify-center rounded-lg
                      bg-yellow-500/20
                    "
                  >
                    <Lightbulb className="size-4 text-yellow-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">
                    Justificación
                  </h3>
                </div>
              </div>
              {project.justificacion ||
              addedSections['justificacion']?.content ? (
                renderLimitedText(
                  project.justificacion ||
                    addedSections['justificacion']?.content ||
                    '',
                  'project-justificacion',
                  'text-muted-foreground'
                )
              ) : (
                <p className="text-muted-foreground">
                  No hay contenido definido aún.
                </p>
              )}
            </div>
          )}

          {/* Objetivo General */}
          <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="flex size-8 items-center justify-center rounded-lg"
                  style={{ backgroundColor: 'rgba(34, 196, 211, 0.2)' }}
                >
                  <Target className="size-4" style={{ color: '#22c4d3' }} />
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Objetivo General
                </h3>
              </div>
              {showEditControls && (
                <button
                  type="button"
                  onClick={() => onEditSection?.(3, addedSections)}
                  className="
                    inline-flex size-8 items-center justify-center gap-2
                    rounded-md text-sm font-medium text-muted-foreground
                    transition-colors
                    hover:bg-accent hover:text-black
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                    disabled:pointer-events-none disabled:opacity-50
                    [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0
                  "
                >
                  <Pencil className="size-4" />
                </button>
              )}
            </div>
            {project.objetivo_general ? (
              renderLimitedText(
                project.objetivo_general,
                'project-objetivo-general',
                'text-muted-foreground'
              )
            ) : (
              <p className="text-muted-foreground">
                No hay objetivo general definido aún.
              </p>
            )}
          </div>

          {/* Requisitos */}
          <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="
                    flex size-8 items-center justify-center rounded-lg
                    bg-amber-500/20
                  "
                >
                  <ClipboardList className="size-4 text-amber-400" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Requisitos
                </h3>
              </div>
              {showEditControls && (
                <button
                  type="button"
                  onClick={() => onEditSection?.(4, addedSections)}
                  className="
                    inline-flex size-8 items-center justify-center gap-2
                    rounded-md text-sm font-medium text-muted-foreground
                    transition-colors
                    hover:bg-accent hover:text-black
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                    disabled:pointer-events-none disabled:opacity-50
                    [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0
                  "
                >
                  <Pencil className="size-4" />
                </button>
              )}
            </div>
            {(() => {
              let reqs: string[] = [];
              try {
                reqs = Array.isArray(project.requirements)
                  ? project.requirements
                  : JSON.parse(project.requirements ?? '[]');
              } catch {
                reqs = [];
              }
              const filtered = reqs.filter(
                (r) => typeof r === 'string' && r.trim() !== ''
              );
              const requisitosKey = 'project-requisitos';
              const isExpanded = expandedTextBlocks[requisitosKey] ?? false;
              const visible = isExpanded ? filtered : filtered.slice(0, 8);
              return filtered.length > 0 ? (
                <>
                  <div
                    className={
                      isExpanded
                        ? `
                          max-h-64 overflow-y-auto pr-2
                          md:max-h-80
                        `
                        : ''
                    }
                  >
                    <ul className="space-y-3">
                      {visible.map((req, idx) => (
                        <li
                          key={idx}
                          className="
                            flex items-start gap-3 text-sm text-muted-foreground
                          "
                        >
                          <div
                            className="
                              mt-0.5 flex size-5 shrink-0 items-center
                              justify-center rounded-full bg-accent/10 text-xs
                              font-medium text-accent
                            "
                          >
                            {idx + 1}
                          </div>
                          {req}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {filtered.length > 8 && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTextBlocks((prev) => ({
                            ...prev,
                            [requisitosKey]: !isExpanded,
                          }))
                        }
                        className="
                          inline-flex items-center text-xs font-semibold
                          text-muted-foreground
                          hover:text-purple-400 hover:underline
                        "
                      >
                        {isExpanded ? 'Ver menos' : 'Ver más'}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">
                  No hay requisitos definidos aún.
                </p>
              );
            })()}
          </div>

          {/* Objetivos Específicos */}
          <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
            <div
              className="
                relative mb-4
                sm:flex sm:items-start sm:justify-between sm:gap-3
              "
            >
              <div
                className="
                  flex items-start gap-3 pr-10
                  sm:pr-0
                "
              >
                <div
                  className="
                    flex size-8 items-center justify-center rounded-lg
                    bg-blue-500/20
                  "
                >
                  <ListChecks className="size-4 text-blue-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold text-foreground">
                    Objetivos Específicos
                  </h3>
                  <span
                    className="
                      mt-1 block text-sm text-muted-foreground
                      sm:mt-0 sm:inline
                    "
                  >
                    {(() => {
                      const objetivos = project.objetivos_especificos ?? [];
                      const completados = objetivos.filter((obj) => {
                        const actividades = orderActivities(
                          obj.actividades ?? []
                        );
                        if (!actividades.length) return false;
                        return actividades.every(isActivityCompleted);
                      }).length;
                      return `${completados}/${objetivos.length} completados`;
                    })()}
                  </span>
                </div>
              </div>
              {showEditControls && (
                <button
                  type="button"
                  onClick={() => onEditSection?.(6, addedSections)}
                  className="
                    absolute top-0 right-0 inline-flex size-8 items-center
                    justify-center gap-2 rounded-md text-sm font-medium
                    text-muted-foreground transition-colors
                    hover:bg-accent hover:text-black
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                    disabled:pointer-events-none disabled:opacity-50
                    sm:static sm:ml-auto
                    [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0
                  "
                >
                  <Pencil className="size-4" />
                </button>
              )}
            </div>
            {project.objetivos_especificos &&
            project.objetivos_especificos.length > 0 ? (
              <div className="space-y-3">
                {project.objetivos_especificos.map((objetivo, idx) => {
                  const actividades = orderActivities(
                    objetivo.actividades ?? []
                  );
                  const actividadesCompletadas = actividades.filter((act) =>
                    isActivityCompleted(act)
                  ).length;
                  const objetivoCompletado =
                    actividades.length > 0 &&
                    actividadesCompletadas === actividades.length;
                  const estadoObjetivo = objetivoCompletado
                    ? 'Completado'
                    : 'En progreso';

                  return (
                    <div
                      key={objetivo.id}
                      className="
                        overflow-hidden rounded-lg border border-border/50
                      "
                    >
                      <button
                        type="button"
                        onClick={() => toggleObjective(objetivo.id)}
                        className="
                          relative w-full p-4 text-left transition-colors
                          hover:bg-muted/30
                        "
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`
                              flex size-6 shrink-0 items-center justify-center
                              rounded-full text-xs font-medium
                              ${
                                objetivoCompletado
                                  ? 'bg-green-500/20 text-green-400'
                                  : 'bg-muted text-muted-foreground'
                              }
                            `}
                          >
                            {objetivoCompletado ? (
                              <CircleCheckBig className="size-4" />
                            ) : (
                              idx + 1
                            )}
                          </div>
                          <div
                            className="
                              min-w-0 flex-1 pr-8
                              sm:pr-0
                            "
                          >
                            <span
                              className={`
                                block text-sm
                                sm:hidden
                                ${
                                  objetivoCompletado
                                    ? 'text-foreground'
                                    : 'text-muted-foreground'
                                }
                              `}
                            >
                              {objetivo.description}
                            </span>
                            <span
                              className={`
                                hidden text-sm
                                sm:inline
                                ${
                                  objetivoCompletado
                                    ? 'text-foreground'
                                    : 'text-muted-foreground'
                                }
                              `}
                            >
                              {objetivo.description}
                            </span>
                            <div
                              className="
                                mt-2 flex flex-col gap-1
                                sm:hidden
                              "
                            >
                              <span className="text-xs text-muted-foreground">
                                {actividadesCompletadas}/{actividades.length}{' '}
                                actividades
                              </span>
                              <span
                                className={`
                                  inline-flex items-center rounded-full border
                                  px-2.5 py-0.5 text-xs font-semibold
                                  ${
                                    objetivoCompletado
                                      ? `
                                        border-transparent bg-green-500/20
                                        text-green-400
                                      `
                                      : `
                                        border-transparent bg-blue-500/20
                                        text-blue-400
                                      `
                                  }
                                `}
                              >
                                {estadoObjetivo}
                              </span>
                            </div>
                          </div>
                          <span
                            className="
                              mr-2 hidden text-xs text-muted-foreground
                              sm:inline
                            "
                          >
                            {actividadesCompletadas}/{actividades.length}{' '}
                            actividades
                          </span>
                          <span
                            className={`
                              hidden items-center rounded-full border px-2.5
                              py-0.5 text-xs font-semibold
                              sm:inline-flex
                              ${
                                objetivoCompletado
                                  ? `
                                    border-transparent bg-green-500/20
                                    text-green-400
                                  `
                                  : `
                                    border-transparent bg-blue-500/20
                                    text-blue-400
                                  `
                              }
                            `}
                          >
                            {estadoObjetivo}
                          </span>
                          <ChevronDown
                            className={`
                              hidden size-4 text-muted-foreground
                              transition-transform
                              sm:block
                              ${
                                expandedObjectives[objetivo.id]
                                  ? 'rotate-180'
                                  : 'rotate-0'
                              }
                            `}
                          />
                        </div>
                        <ChevronDown
                          className={`
                            absolute top-4 right-2 size-4 text-muted-foreground
                            transition-transform
                            sm:hidden
                            ${
                              expandedObjectives[objetivo.id]
                                ? 'rotate-180'
                                : 'rotate-0'
                            }
                          `}
                        />
                      </button>

                      {expandedObjectives[objetivo.id] &&
                        actividades.length > 0 && (
                          <div className="border-t border-border/50 bg-muted/20">
                            {actividades.map((actividad, actIdx) => {
                              const activityId = normalizeActivityId(
                                (
                                  actividad as {
                                    id?: unknown;
                                    activityId?: unknown;
                                    activity_id?: unknown;
                                  }
                                ).id ??
                                  (
                                    actividad as {
                                      activityId?: unknown;
                                    }
                                  ).activityId ??
                                  (
                                    actividad as {
                                      activity_id?: unknown;
                                    }
                                  ).activity_id
                              );
                              const activityKey =
                                activityId ??
                                -(objetivo.id * 1000 + actIdx + 1);
                              const deliverableUrl =
                                (activityId
                                  ? deliverableOverrides[activityId]?.url
                                  : '') ??
                                actividad.deliverableUrl ??
                                '';
                              const activityDescription =
                                activityDescriptions[activityKey] ??
                                actividad.deliverableDescription ??
                                '';
                              const deliverableSubmittedAt =
                                (activityId
                                  ? deliverableOverrides[activityId]
                                      ?.submittedAt
                                  : '') ??
                                actividad.deliverableSubmittedAt ??
                                '';
                              const resolvedActivityLinkUrl =
                                getResolvedActivityLinkUrl(
                                  activityId,
                                  actividad.linkUrl
                                );
                              const hasSavedDescription = Boolean(
                                actividad.deliverableDescription
                              );
                              const isEditingDescription =
                                editingDescriptions[activityKey] ??
                                !hasSavedDescription;
                              const isUploading = activityId
                                ? uploadingActivities[activityId]
                                : false;
                              const uploadProgressValue = activityId
                                ? (uploadProgress[activityId] ?? 0)
                                : 0;
                              const isSaving = activityId
                                ? savingDescriptions[activityId]
                                : false;
                              const isRemoving = activityId
                                ? removingActivities[activityId]
                                : false;
                              const actividadCompletada = Boolean(
                                deliverableUrl || resolvedActivityLinkUrl
                              );
                              const estadoActividad = actividadCompletada
                                ? 'Completado'
                                : 'En progreso';

                              return (
                                <div
                                  key={actIdx}
                                  className="
                                    border-b border-border/30
                                    last:border-b-0
                                  "
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleActivity(
                                        activityKey,
                                        activityId ?? undefined
                                      )
                                    }
                                    className="
                                      w-full p-4 text-left transition-colors
                                      hover:bg-muted/30
                                    "
                                  >
                                    <div className="sm:hidden">
                                      <div
                                        className="
                                          flex items-center justify-between
                                          gap-2
                                        "
                                      >
                                        <span
                                          className="
                                            text-xs text-muted-foreground
                                          "
                                        >
                                          Actividad {actIdx + 1}
                                        </span>
                                        <ChevronDown
                                          className={`
                                            size-4 flex-shrink-0
                                            text-muted-foreground
                                            transition-transform
                                            ${
                                              expandedActivities[activityKey]
                                                ? 'rotate-180'
                                                : 'rotate-0'
                                            }
                                          `}
                                        />
                                      </div>
                                      <h4
                                        className="
                                          mt-1 text-sm font-medium
                                          text-foreground
                                        "
                                      >
                                        {actividad.descripcion}
                                      </h4>
                                      {(actividad.startDate ||
                                        actividad.endDate) && (
                                        <div
                                          className="
                                            mt-1 flex items-center gap-3 text-xs
                                            text-muted-foreground
                                          "
                                        >
                                          {actividad.startDate && (
                                            <span
                                              className="
                                                flex items-center gap-1
                                              "
                                            >
                                              <Calendar className="size-3" />
                                              {formatActivityDate(
                                                actividad.startDate
                                              )}
                                            </span>
                                          )}
                                          {actividad.startDate &&
                                            actividad.endDate && <span>-</span>}
                                          {actividad.endDate && (
                                            <span
                                              className="
                                                flex items-center gap-1
                                              "
                                            >
                                              <Clock className="size-3" />
                                              {formatActivityDate(
                                                actividad.endDate
                                              )}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      <div className="mt-2 flex flex-col gap-2">
                                        <span
                                          className={`
                                            inline-flex items-center
                                            rounded-full border px-2.5 py-0.5
                                            text-xs font-semibold
                                            ${
                                              actividadCompletada
                                                ? `
                                                  border-transparent
                                                  bg-green-500/20 text-green-400
                                                `
                                                : `
                                                  border-transparent
                                                  bg-blue-500/20 text-blue-400
                                                `
                                            }
                                          `}
                                        >
                                          {estadoActividad}
                                        </span>
                                      </div>
                                    </div>
                                    <div
                                      className="
                                        hidden
                                        sm:flex sm:items-center
                                        sm:justify-between
                                      "
                                    >
                                      <div className="flex flex-col gap-1">
                                        <div className="flex items-center gap-2">
                                          <span
                                            className="
                                              text-xs text-muted-foreground
                                            "
                                          >
                                            Actividad {actIdx + 1}
                                          </span>
                                          <span
                                            className={`
                                              inline-flex items-center
                                              rounded-full border px-2.5 py-0.5
                                              text-xs font-semibold
                                              ${
                                                actividadCompletada
                                                  ? `
                                                    border-transparent
                                                    bg-green-500/20
                                                    text-green-400
                                                  `
                                                  : `
                                                    border-transparent
                                                    bg-blue-500/20 text-blue-400
                                                  `
                                              }
                                            `}
                                          >
                                            {estadoActividad}
                                          </span>
                                        </div>
                                        <div
                                          className="
                                            flex flex-wrap items-center gap-x-3
                                            gap-y-1
                                          "
                                        >
                                          <h4
                                            className="
                                              text-sm font-medium
                                              text-foreground
                                            "
                                          >
                                            {actividad.descripcion}
                                          </h4>
                                          {(actividad.startDate ||
                                            actividad.endDate) && (
                                            <div
                                              className="
                                                flex items-center gap-3 text-xs
                                                text-muted-foreground
                                              "
                                            >
                                              {actividad.startDate && (
                                                <span
                                                  className="
                                                    flex items-center gap-1
                                                  "
                                                >
                                                  <Calendar className="size-3" />
                                                  {formatActivityDate(
                                                    actividad.startDate
                                                  )}
                                                </span>
                                              )}
                                              {actividad.startDate &&
                                                actividad.endDate && (
                                                  <span>-</span>
                                                )}
                                              {actividad.endDate && (
                                                <span
                                                  className="
                                                    flex items-center gap-1
                                                  "
                                                >
                                                  <Clock className="size-3" />
                                                  {formatActivityDate(
                                                    actividad.endDate
                                                  )}
                                                </span>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <ChevronDown
                                          className={`
                                            size-4 flex-shrink-0
                                            text-muted-foreground
                                            transition-transform
                                            ${
                                              expandedActivities[activityKey]
                                                ? 'rotate-180'
                                                : 'rotate-0'
                                            }
                                          `}
                                        />
                                      </div>
                                    </div>
                                  </button>

                                  {expandedActivities[activityKey] && (
                                    <div className="space-y-3 px-4 pb-4">
                                      <div
                                        className="
                                          mt-2 rounded-lg bg-muted/30 p-3
                                        "
                                      >
                                        <span
                                          className="
                                            mb-1 block text-xs font-medium
                                            text-muted-foreground
                                          "
                                        >
                                          Descripción
                                        </span>
                                        <textarea
                                          value={activityDescription}
                                          onChange={(event) =>
                                            setActivityDescriptions((prev) => ({
                                              ...prev,
                                              [activityKey]: event.target.value,
                                            }))
                                          }
                                          readOnly={!isEditingDescription}
                                          className={`
                                            w-full rounded-md border
                                            border-border/60 bg-background/60
                                            px-3 py-2 text-sm text-foreground
                                            focus-visible:ring-2
                                            focus-visible:ring-ring
                                            focus-visible:outline-none
                                            ${
                                              isEditingDescription
                                                ? ''
                                                : `
                                                  cursor-not-allowed opacity-70
                                                `
                                            }
                                          `}
                                          rows={3}
                                          placeholder="Describe el entregable..."
                                        />
                                        {canUploadDeliverables && (
                                          <div className="mt-2 flex justify-end">
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                if (!isEditingDescription) {
                                                  setEditingDescriptions(
                                                    (prev) => ({
                                                      ...prev,
                                                      [activityKey]: true,
                                                    })
                                                  );
                                                  return;
                                                }

                                                if (!activityId) {
                                                  alert(
                                                    'Guarda el proyecto para generar la actividad antes de editar la descripción.'
                                                  );
                                                  return;
                                                }

                                                const success =
                                                  await handleDescriptionSave(
                                                    activityId,
                                                    activityDescription
                                                  );
                                                if (success) {
                                                  setEditingDescriptions(
                                                    (prev) => ({
                                                      ...prev,
                                                      [activityKey]: false,
                                                    })
                                                  );
                                                }
                                              }}
                                              disabled={!activityId || isSaving}
                                              className="
                                                inline-flex h-8 items-center
                                                justify-center rounded-[12px]
                                                bg-[#22c4d3] px-3 text-xs
                                                font-semibold text-[#01152d]
                                                transition-colors
                                                hover:bg-[#1fb4c2]
                                                disabled:cursor-not-allowed
                                                disabled:opacity-70
                                              "
                                            >
                                              {isSaving
                                                ? 'Guardando...'
                                                : isEditingDescription
                                                  ? 'Guardar Descripción'
                                                  : 'Editar Descripción'}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                      <div className="rounded-lg bg-muted/30 p-3">
                                        <span
                                          className="
                                            mb-2 block text-xs font-medium
                                            text-muted-foreground
                                          "
                                        >
                                          Entrega
                                        </span>
                                        {canUploadDeliverables && (
                                          <label
                                            className="
                                              inline-flex h-9 cursor-pointer
                                              items-center gap-2 rounded-[13px]
                                              bg-[#22c4d3] px-3 text-sm
                                              font-medium text-[#01152d]
                                              transition-colors
                                              hover:bg-[#1fb4c2]
                                            "
                                          >
                                            <Upload className="size-4" />
                                            {isUploading
                                              ? 'Subiendo...'
                                              : 'Subir entregable'}
                                            <input
                                              type="file"
                                              className="hidden"
                                              onChange={(event) => {
                                                if (!activityId) {
                                                  alert(
                                                    'Guarda el proyecto para generar la actividad antes de subir un entregable.'
                                                  );
                                                  return;
                                                }
                                                const selectedFile =
                                                  event.target.files?.[0];
                                                if (!selectedFile) return;
                                                void handleDeliverableUpload(
                                                  activityId,
                                                  selectedFile,
                                                  activityDescription
                                                );
                                              }}
                                            />
                                          </label>
                                        )}
                                        {isUploading && (
                                          <div
                                            className="
                                              mt-3 rounded-lg border
                                              border-border/40 bg-background/60
                                              p-3
                                            "
                                          >
                                            <div
                                              className="
                                                mb-2 flex items-center gap-2
                                                text-sm text-muted-foreground
                                              "
                                            >
                                              <span
                                                className="
                                                  size-2 animate-pulse
                                                  rounded-full bg-[#22c4d3]
                                                "
                                              />
                                              Subiendo archivo...{' '}
                                              {uploadProgressValue}%
                                            </div>
                                            <Progress
                                              value={uploadProgressValue}
                                              className="h-2 w-full"
                                            />
                                          </div>
                                        )}
                                        {deliverableUrl && (
                                          <div
                                            className="
                                              mt-3 rounded-lg border
                                              border-green-500/20
                                              bg-green-500/10 p-3
                                            "
                                          >
                                            <div
                                              className="
                                                mb-2 flex items-center
                                                justify-between
                                              "
                                            >
                                              <span
                                                className="
                                                  flex items-center gap-2
                                                  text-sm font-medium
                                                  text-green-400
                                                "
                                              >
                                                <CircleCheckBig className="size-4" />
                                                Entregado
                                              </span>
                                              <div
                                                className="
                                                  flex items-center gap-2
                                                "
                                              >
                                                {deliverableSubmittedAt && (
                                                  <span
                                                    className="
                                                      text-xs
                                                      text-muted-foreground
                                                    "
                                                  >
                                                    {formatDateTime(
                                                      deliverableSubmittedAt
                                                    )}
                                                  </span>
                                                )}
                                                {canUploadDeliverables && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      if (!activityId) return;
                                                      void handleDeliverableRemove(
                                                        activityId
                                                      );
                                                    }}
                                                    disabled={
                                                      !activityId || isRemoving
                                                    }
                                                    className="
                                                      inline-flex h-7 items-center
                                                      justify-center
                                                      rounded-[10px] border
                                                      border-red-500/30
                                                      bg-red-500/10 px-2
                                                      text-[11px] font-semibold
                                                      text-red-300
                                                      transition-colors
                                                      hover:bg-red-500/20
                                                      disabled:cursor-not-allowed
                                                      disabled:opacity-70
                                                    "
                                                  >
                                                    {isRemoving
                                                      ? 'Quitando...'
                                                      : 'Quitar archivo'}
                                                  </button>
                                                )}
                                              </div>
                                            </div>
                                            <div
                                              className="
                                                mb-2 flex items-center gap-2
                                                text-sm text-muted-foreground
                                              "
                                            >
                                              <FileText className="size-4" />
                                              {(activityId
                                                ? deliverableOverrides[
                                                    activityId
                                                  ]?.name
                                                : undefined) ??
                                                actividad.deliverableName}
                                            </div>
                                            {activityDescription && (
                                              <div
                                                className="
                                                  mt-2 border-t
                                                  border-green-500/20 pt-2
                                                "
                                              >
                                                <span
                                                  className="
                                                    text-xs
                                                    text-muted-foreground
                                                  "
                                                >
                                                  Retroalimentación:
                                                </span>
                                                <div className="mt-1">
                                                  {renderLimitedText(
                                                    activityDescription,
                                                    `activity-feedback-${activityKey}`,
                                                    'text-foreground'
                                                  )}
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                      {/* Link/URL Section */}
                                      <div className="rounded-lg bg-muted/30 p-3">
                                        <span
                                          className="
                                            mb-2 block text-xs font-medium
                                            text-muted-foreground
                                          "
                                        >
                                          Link / URL del Entregable
                                        </span>
                                        {editingActivityLinks[activityKey] ? (
                                          <div className="flex flex-col gap-2">
                                            <input
                                              type="url"
                                              placeholder="https://ejemplo.com"
                                              value={
                                                activityLinkValues[
                                                  activityKey
                                                ] ??
                                                resolvedActivityLinkUrl ??
                                                ''
                                              }
                                              onChange={(event) =>
                                                setActivityLinkValues(
                                                  (prev) => ({
                                                    ...prev,
                                                    [activityKey]:
                                                      event.target.value,
                                                  })
                                                )
                                              }
                                              className="
                                                w-full rounded-md border
                                                border-border/60
                                                bg-background/60 px-3 py-2
                                                text-sm text-foreground
                                                focus-visible:ring-2
                                                focus-visible:ring-ring
                                                focus-visible:outline-none
                                              "
                                            />
                                            <div className="flex justify-end gap-2">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setEditingActivityLinks(
                                                    (prev) => ({
                                                      ...prev,
                                                      [activityKey]: false,
                                                    })
                                                  );
                                                  setActivityLinkValues(
                                                    (prev) => {
                                                      const updated = {
                                                        ...prev,
                                                      };
                                                      delete updated[
                                                        activityKey
                                                      ];
                                                      return updated;
                                                    }
                                                  );
                                                }}
                                                className="
                                                  inline-flex h-8 items-center
                                                  justify-center rounded-[12px]
                                                  border border-muted-foreground
                                                  px-3 text-xs font-semibold
                                                  text-muted-foreground
                                                  transition-colors
                                                  hover:bg-muted/50
                                                "
                                              >
                                                Cancelar
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  if (activityId) {
                                                    void handleSaveActivityLink(
                                                      activityId
                                                    );
                                                  }
                                                }}
                                                disabled={!activityId}
                                                className="
                                                  inline-flex h-8 items-center
                                                  justify-center rounded-[12px]
                                                  bg-[#22c4d3] px-3 text-xs
                                                  font-semibold text-[#01152d]
                                                  transition-colors
                                                  hover:bg-[#1fb4c2]
                                                  disabled:cursor-not-allowed
                                                  disabled:opacity-70
                                                "
                                              >
                                                {savingActivityLinks[
                                                  activityKey
                                                ]
                                                  ? 'Guardando...'
                                                  : 'Guardar Link'}
                                              </button>
                                            </div>
                                          </div>
                                        ) : (
                                          <div
                                            className="
                                              flex max-w-3xl items-center
                                              justify-between
                                            "
                                          >
                                            {resolvedActivityLinkUrl ? (
                                              <a
                                                href={resolvedActivityLinkUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="
                                                  text-sm break-all
                                                  text-cyan-400 underline
                                                  hover:text-cyan-300
                                                "
                                              >
                                                {resolvedActivityLinkUrl}
                                              </a>
                                            ) : (
                                              <span
                                                className="
                                                  text-sm text-muted-foreground
                                                "
                                              >
                                                No hay link asignado
                                              </span>
                                            )}
                                            {canUploadDeliverables &&
                                              activityId && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setEditingActivityLinks(
                                                      (prev) => ({
                                                        ...prev,
                                                        [activityKey]: true,
                                                      })
                                                    );
                                                    setActivityLinkValues(
                                                      (prev) => ({
                                                        ...prev,
                                                        [activityKey]:
                                                          resolvedActivityLinkUrl ??
                                                          '',
                                                      })
                                                    );
                                                  }}
                                                  className="
                                                    ml-2 inline-flex size-8
                                                    shrink-0 items-center
                                                    justify-center rounded-md
                                                    text-sm font-medium
                                                    text-muted-foreground
                                                    transition-colors
                                                    hover:bg-accent
                                                    hover:text-black
                                                  "
                                                >
                                                  <Pencil className="size-4" />
                                                </button>
                                              )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No hay objetivos específicos definidos aún.
              </p>
            )}
          </div>

          {/* Cronograma */}
          <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
            <div
              className="
                mb-4 grid gap-3
                sm:grid-cols-[1fr_auto] sm:items-center
              "
            >
              <div className="flex items-center gap-3">
                <div
                  className="
                    flex size-8 items-center justify-center rounded-lg
                    bg-purple-500/20
                  "
                >
                  <Calendar className="size-4 text-purple-400" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Cronograma
                </h3>
              </div>
              <div
                className="
                  flex items-center gap-2
                  sm:justify-end
                "
              >
                <div className="flex items-center gap-1 rounded-lg bg-muted/30 p-1">
                  {(['dias', 'semanas', 'meses'] as const).map((view) => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => setTimelineView(view)}
                      className={`
                        inline-flex h-7 items-center justify-center gap-2
                        rounded-md px-3 text-xs font-medium whitespace-nowrap
                        ring-offset-background transition-colors
                        focus-visible:ring-2 focus-visible:ring-ring
                        focus-visible:ring-offset-2 focus-visible:outline-none
                        disabled:pointer-events-none disabled:opacity-50
                        ${
                          timelineView === view
                            ? `
                              bg-accent text-background
                              hover:bg-accent/90
                            `
                            : `
                              text-muted-foreground
                              hover:bg-accent hover:text-foreground
                            `
                        }
                      `}
                    >
                      {view === 'dias'
                        ? 'Días'
                        : view === 'semanas'
                          ? 'Semanas'
                          : 'Meses'}
                    </button>
                  ))}
                </div>
                {showEditControls && (
                  <button
                    type="button"
                    onClick={() => onEditSection?.(7, addedSections)}
                    className="
                      inline-flex size-8 items-center justify-center gap-2
                      rounded-md text-sm font-medium text-muted-foreground
                      transition-colors
                      hover:bg-accent hover:text-black
                      focus-visible:ring-2 focus-visible:ring-ring
                      focus-visible:ring-offset-2 focus-visible:outline-none
                      disabled:pointer-events-none disabled:opacity-50
                      [&_svg]:pointer-events-none [&_svg]:size-4
                      [&_svg]:shrink-0
                    "
                  >
                    <Pencil className="size-4" />
                  </button>
                )}
              </div>
            </div>
            {(() => {
              const allRows = getTimelineRows();
              const timelineRows = allRows.filter(
                (row) => row.startDate && row.endDate
              );
              const rangeStart = timelineRows.reduce<Date | null>(
                (acc, row) =>
                  !row.startDate
                    ? acc
                    : acc
                      ? row.startDate < acc
                        ? row.startDate
                        : acc
                      : row.startDate,
                null
              );
              const rangeEnd = timelineRows.reduce<Date | null>(
                (acc, row) =>
                  !row.endDate
                    ? acc
                    : acc
                      ? row.endDate > acc
                        ? row.endDate
                        : acc
                      : row.endDate,
                null
              );
              const columns = getTimelineColumns(
                rangeStart,
                rangeEnd,
                timelineView
              );
              const columnWidth = 80;
              const gridWidth = Math.max(columns.length * columnWidth, 1);
              const msPerDay = 1000 * 60 * 60 * 24;
              const toUTCStart = (date: Date) =>
                Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
              const diffDays = (from: Date, to: Date) =>
                Math.max(
                  0,
                  Math.floor((toUTCStart(to) - toUTCStart(from)) / msPerDay)
                );
              const today = new Date();
              const todayUTC = new Date(
                Date.UTC(
                  today.getUTCFullYear(),
                  today.getUTCMonth(),
                  today.getUTCDate()
                )
              );

              const getStatusClass = (row: {
                startDate: Date | null;
                endDate: Date | null;
                deliverableUrl?: string | null;
                linkUrl?: string | null;
              }) => {
                if (row.deliverableUrl || row.linkUrl) return 'bg-green-500';
                if (!row.startDate || !row.endDate)
                  return 'bg-muted-foreground/50';
                if (row.endDate < todayUTC) return 'bg-red-500';
                if (row.startDate <= todayUTC && row.endDate >= todayUTC) {
                  return 'bg-accent';
                }
                return 'bg-muted-foreground/50';
              };

              if (timelineRows.length === 0) {
                return (
                  <p className="text-sm text-muted-foreground">
                    No hay cronograma definido aún.
                  </p>
                );
              }

              return (
                <>
                  <div
                    className="
                      w-full max-w-full scrollbar-thin overflow-x-auto
                      [&::-webkit-scrollbar]:h-1.5
                      [&::-webkit-scrollbar-thumb]:rounded-full
                      [&::-webkit-scrollbar-thumb]:bg-border/50
                      hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/30
                      [&::-webkit-scrollbar-track]:bg-transparent
                    "
                  >
                    <div className="flex min-w-[720px]">
                      <div className="w-52 shrink-0 border-r border-border/30">
                        <div
                          className="
                            mb-2 flex h-10 items-end border-b border-border/50
                            pr-3 pb-2
                          "
                        >
                          <span
                            className="
                              text-xs font-medium text-muted-foreground
                            "
                          >
                            Actividad
                          </span>
                        </div>
                        <div className="space-y-2">
                          {timelineRows.map((row) => (
                            <div
                              key={row.key}
                              className="flex h-6 items-center pr-3"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-accent">
                                  {row.key}
                                </span>
                                <span
                                  className="
                                    max-w-[140px] truncate text-xs
                                    text-foreground
                                  "
                                  title={row.title}
                                >
                                  {row.title}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div style={{ minWidth: gridWidth }}>
                          <div className="mb-2 flex h-10 border-b border-border/50">
                            {columns.map((column, index) => (
                              <div
                                key={`${column.label}-${index}`}
                                className="
                                  flex flex-col justify-end border-l
                                  border-border/30 px-1 pb-2 text-center
                                  first:border-l-0
                                "
                                style={{ width: columnWidth }}
                              >
                                <div
                                  className="
                                    truncate text-xs text-muted-foreground
                                  "
                                >
                                  {column.label}
                                </div>
                                <div
                                  className="
                                    truncate text-xs font-medium text-foreground
                                  "
                                >
                                  {column.sublabel}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="space-y-2">
                            {timelineRows.map((row) => {
                              if (
                                !row.startDate ||
                                !row.endDate ||
                                !rangeStart
                              ) {
                                return null;
                              }
                              const startDate = row.startDate;
                              const endDate = row.endDate;
                              const getUnitRange = () => {
                                if (timelineView === 'dias') {
                                  const offsetUnits = diffDays(
                                    rangeStart,
                                    startDate
                                  );
                                  const durationUnits =
                                    diffDays(startDate, endDate) + 1;
                                  return { offsetUnits, durationUnits };
                                }

                                if (timelineView === 'semanas') {
                                  const offsetDays = diffDays(
                                    rangeStart,
                                    startDate
                                  );
                                  const endOffsetDays = diffDays(
                                    rangeStart,
                                    endDate
                                  );
                                  const offsetUnits = Math.floor(
                                    offsetDays / 7
                                  );
                                  const durationUnits =
                                    Math.floor(endOffsetDays / 7) -
                                    offsetUnits +
                                    1;
                                  return { offsetUnits, durationUnits };
                                }

                                const rangeMonthIndex =
                                  rangeStart.getUTCFullYear() * 12 +
                                  rangeStart.getUTCMonth();
                                const startIndex =
                                  startDate.getUTCFullYear() * 12 +
                                  startDate.getUTCMonth();
                                const endIndex =
                                  endDate.getUTCFullYear() * 12 +
                                  endDate.getUTCMonth();
                                const offsetUnits =
                                  startIndex - rangeMonthIndex;
                                const durationUnits = endIndex - startIndex + 1;
                                return { offsetUnits, durationUnits };
                              };

                              const { offsetUnits, durationUnits } =
                                getUnitRange();
                              const leftPx = offsetUnits * columnWidth;
                              const widthPx = durationUnits * columnWidth;
                              return (
                                <div
                                  key={`row-${row.key}`}
                                  className="
                                    group relative h-6 rounded bg-muted/20
                                  "
                                >
                                  <div className="absolute inset-0 flex">
                                    {columns.map((_, index) => (
                                      <div
                                        key={`grid-${row.key}-${index}`}
                                        className="
                                          border-l border-border/20
                                          first:border-l-0
                                        "
                                        style={{ width: columnWidth }}
                                      />
                                    ))}
                                  </div>
                                  <div
                                    className={`
                                      absolute top-1 h-4 rounded-full
                                      transition-all
                                      group-hover:opacity-80
                                      ${getStatusClass(row)}
                                    `}
                                    title={`${row.title}: ${formatShortDate(
                                      startDate
                                    )} - ${formatShortDate(endDate)}`}
                                    style={{
                                      left: leftPx,
                                      width: widthPx,
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className="
                      mt-4 flex flex-wrap items-center gap-4 border-t
                      border-border/50 pt-4
                    "
                  >
                    <span className="text-xs text-muted-foreground">
                      Estado:
                    </span>
                    <div className="flex items-center gap-1">
                      <div className="size-3 rounded-full bg-green-500" />
                      <span className="text-xs text-muted-foreground">
                        Completado
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="size-3 rounded-full bg-accent" />
                      <span className="text-xs text-muted-foreground">
                        En progreso
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="size-3 rounded-full bg-muted-foreground/50" />
                      <span className="text-xs text-muted-foreground">
                        Pendiente
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="size-3 rounded-full bg-red-500" />
                      <span className="text-xs text-muted-foreground">
                        Atrasado
                      </span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </TabsContent>
        <ActivitiesPanelGroup merged={isWorkspaceMenu}>
          <ActivitiesSectionPanel merged={isWorkspaceMenu} value="submissions">
            {/* Entregas por Objetivo */}
            {project.plan ? (
              <ProjectPlanBoard plan={project.plan} actions={planActions} />
            ) : (
              <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
                <div
                  className="
                relative mb-4
                sm:flex sm:items-start sm:justify-between sm:gap-3
              "
                >
                  <div
                    className="
                  flex items-start gap-3 pr-10
                  sm:pr-0
                "
                  >
                    <div
                      className="
                    flex size-8 items-center justify-center rounded-lg
                    bg-blue-500/20
                  "
                    >
                      <ListChecks className="size-4 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold text-foreground">
                        Entregas por Objetivo
                      </h3>
                      <span
                        className="
                      mt-1 block text-sm text-muted-foreground
                      sm:mt-0 sm:inline
                    "
                      >
                        {(() => {
                          const objetivos = project.objetivos_especificos ?? [];
                          const completados = objetivos.filter(
                            (obj) =>
                              (obj.actividades ?? []).length > 0 &&
                              (obj.actividades ?? []).every(
                                (act) => act.startDate && act.endDate
                              )
                          ).length;
                          return `${completados}/${objetivos.length} completados`;
                        })()}
                      </span>
                    </div>
                  </div>
                  {showEditControls && (
                    <button
                      type="button"
                      onClick={() => onEditSection?.(6, addedSections)}
                      className="
                    absolute top-0 right-0 inline-flex size-8 items-center
                    justify-center gap-2 rounded-md text-sm font-medium
                    text-muted-foreground transition-colors
                    hover:bg-accent hover:text-black
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                    disabled:pointer-events-none disabled:opacity-50
                    sm:static sm:ml-auto
                    [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0
                  "
                    >
                      <Pencil className="size-4" />
                    </button>
                  )}
                </div>
                {project.objetivos_especificos &&
                project.objetivos_especificos.length > 0 ? (
                  <div className="space-y-3">
                    {project.objetivos_especificos.map((objetivo, idx) => {
                      const actividades = orderActivities(
                        objetivo.actividades ?? []
                      );
                      const actividadesCompletadas = actividades.filter((act) =>
                        isActivityCompleted(act)
                      ).length;
                      const objetivoCompletado =
                        actividades.length > 0 &&
                        actividadesCompletadas === actividades.length;
                      const estadoObjetivo = objetivoCompletado
                        ? 'Completado'
                        : 'En progreso';

                      return (
                        <div
                          key={objetivo.id}
                          className="
                        overflow-hidden rounded-lg border border-border/50
                      "
                        >
                          <button
                            type="button"
                            onClick={() => toggleObjective(objetivo.id)}
                            className="
                          relative w-full p-4 text-left transition-colors
                          hover:bg-muted/30
                        "
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={`
                              flex size-6 shrink-0 items-center justify-center
                              rounded-full text-xs font-medium
                              ${
                                objetivoCompletado
                                  ? 'bg-green-500/20 text-green-400'
                                  : 'bg-muted text-muted-foreground'
                              }
                            `}
                              >
                                {objetivoCompletado ? (
                                  <CircleCheckBig className="size-4" />
                                ) : (
                                  idx + 1
                                )}
                              </div>
                              <div
                                className="
                              min-w-0 flex-1 pr-8
                              sm:pr-0
                            "
                              >
                                <span
                                  className={`
                                block text-sm
                                sm:hidden
                                ${
                                  objetivoCompletado
                                    ? 'text-foreground'
                                    : 'text-muted-foreground'
                                }
                              `}
                                >
                                  {objetivo.description}
                                </span>
                                <span
                                  className={`
                                hidden text-sm
                                sm:inline
                                ${
                                  objetivoCompletado
                                    ? 'text-foreground'
                                    : 'text-muted-foreground'
                                }
                              `}
                                >
                                  {objetivo.description}
                                </span>
                                <div
                                  className="
                                mt-2 flex flex-col gap-1
                                sm:hidden
                              "
                                >
                                  <span className="text-xs text-muted-foreground">
                                    {actividadesCompletadas}/
                                    {actividades.length} actividades
                                  </span>
                                  <span
                                    className={`
                                  inline-flex items-center rounded-full border
                                  px-2.5 py-0.5 text-xs font-semibold
                                  ${
                                    objetivoCompletado
                                      ? `
                                        border-transparent bg-green-500/20
                                        text-green-400
                                      `
                                      : `
                                        border-transparent bg-blue-500/20
                                        text-blue-400
                                      `
                                  }
                                `}
                                  >
                                    {estadoObjetivo}
                                  </span>
                                </div>
                              </div>
                              <span
                                className="
                              mr-2 hidden text-xs text-muted-foreground
                              sm:inline
                            "
                              >
                                {actividadesCompletadas}/{actividades.length}{' '}
                                actividades
                              </span>
                              <span
                                className={`
                              hidden items-center rounded-full border px-2.5
                              py-0.5 text-xs font-semibold
                              sm:inline-flex
                              ${
                                objetivoCompletado
                                  ? `
                                    border-transparent bg-green-500/20
                                    text-green-400
                                  `
                                  : `
                                    border-transparent bg-blue-500/20
                                    text-blue-400
                                  `
                              }
                            `}
                              >
                                {estadoObjetivo}
                              </span>
                              <ChevronDown
                                className={`
                              hidden size-4 text-muted-foreground
                              transition-transform
                              sm:block
                              ${
                                expandedObjectives[objetivo.id]
                                  ? 'rotate-180'
                                  : 'rotate-0'
                              }
                            `}
                              />
                            </div>
                            <ChevronDown
                              className={`
                            absolute top-4 right-2 size-4 text-muted-foreground
                            transition-transform
                            sm:hidden
                            ${
                              expandedObjectives[objetivo.id]
                                ? 'rotate-180'
                                : 'rotate-0'
                            }
                          `}
                            />
                          </button>

                          {expandedObjectives[objetivo.id] &&
                            actividades.length > 0 && (
                              <div className="border-t border-border/50 bg-muted/20">
                                {actividades.map((actividad, actIdx) => {
                                  const activityId = normalizeActivityId(
                                    (
                                      actividad as {
                                        id?: unknown;
                                        activityId?: unknown;
                                        activity_id?: unknown;
                                      }
                                    ).id ??
                                      (
                                        actividad as {
                                          activityId?: unknown;
                                        }
                                      ).activityId ??
                                      (
                                        actividad as {
                                          activity_id?: unknown;
                                        }
                                      ).activity_id
                                  );
                                  const activityKey =
                                    activityId ??
                                    -(objetivo.id * 1000 + actIdx + 1);
                                  const deliverableUrl =
                                    (activityId
                                      ? deliverableOverrides[activityId]?.url
                                      : '') ??
                                    actividad.deliverableUrl ??
                                    '';
                                  const activityDescription =
                                    activityDescriptions[activityKey] ??
                                    actividad.deliverableDescription ??
                                    '';
                                  const deliverableSubmittedAt =
                                    (activityId
                                      ? deliverableOverrides[activityId]
                                          ?.submittedAt
                                      : '') ??
                                    actividad.deliverableSubmittedAt ??
                                    '';
                                  const resolvedActivityLinkUrl =
                                    getResolvedActivityLinkUrl(
                                      activityId,
                                      actividad.linkUrl
                                    );
                                  const hasSavedDescription = Boolean(
                                    actividad.deliverableDescription
                                  );
                                  const isEditingDescription =
                                    editingDescriptions[activityKey] ??
                                    !hasSavedDescription;
                                  const isUploading = activityId
                                    ? uploadingActivities[activityId]
                                    : false;
                                  const uploadProgressValue = activityId
                                    ? (uploadProgress[activityId] ?? 0)
                                    : 0;
                                  const isSaving = activityId
                                    ? savingDescriptions[activityId]
                                    : false;
                                  const isRemoving = activityId
                                    ? removingActivities[activityId]
                                    : false;
                                  const actividadCompletada = Boolean(
                                    deliverableUrl || resolvedActivityLinkUrl
                                  );
                                  const estadoActividad = actividadCompletada
                                    ? 'Completado'
                                    : 'En progreso';

                                  return (
                                    <div
                                      key={actIdx}
                                      className="
                                    border-b border-border/30
                                    last:border-b-0
                                  "
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleActivity(
                                            activityKey,
                                            activityId ?? undefined
                                          )
                                        }
                                        className="
                                      w-full p-4 text-left transition-colors
                                      hover:bg-muted/30
                                    "
                                      >
                                        <div className="sm:hidden">
                                          <div
                                            className="
                                          flex items-center justify-between
                                          gap-2
                                        "
                                          >
                                            <span
                                              className="
                                            text-xs text-muted-foreground
                                          "
                                            >
                                              Actividad {actIdx + 1}
                                            </span>
                                            <ChevronDown
                                              className={`
                                            size-4 flex-shrink-0
                                            text-muted-foreground
                                            transition-transform
                                            ${
                                              expandedActivities[activityKey]
                                                ? 'rotate-180'
                                                : 'rotate-0'
                                            }
                                          `}
                                            />
                                          </div>
                                          <h4
                                            className="
                                          mt-1 text-sm font-medium
                                          text-foreground
                                        "
                                          >
                                            {actividad.descripcion}
                                          </h4>
                                          {(actividad.startDate ||
                                            actividad.endDate) && (
                                            <div
                                              className="
                                            mt-1 flex items-center gap-3 text-xs
                                            text-muted-foreground
                                          "
                                            >
                                              {actividad.startDate && (
                                                <span
                                                  className="
                                                flex items-center gap-1
                                              "
                                                >
                                                  <Calendar className="size-3" />
                                                  {formatActivityDate(
                                                    actividad.startDate
                                                  )}
                                                </span>
                                              )}
                                              {actividad.startDate &&
                                                actividad.endDate && (
                                                  <span>-</span>
                                                )}
                                              {actividad.endDate && (
                                                <span
                                                  className="
                                                flex items-center gap-1
                                              "
                                                >
                                                  <Clock className="size-3" />
                                                  {formatActivityDate(
                                                    actividad.endDate
                                                  )}
                                                </span>
                                              )}
                                            </div>
                                          )}
                                          <div className="mt-2 flex flex-col gap-2">
                                            <span
                                              className={`
                                            inline-flex items-center
                                            rounded-full border px-2.5 py-0.5
                                            text-xs font-semibold
                                            ${
                                              actividadCompletada
                                                ? `
                                                  border-transparent
                                                  bg-green-500/20 text-green-400
                                                `
                                                : `
                                                  border-transparent
                                                  bg-blue-500/20 text-blue-400
                                                `
                                            }
                                          `}
                                            >
                                              {estadoActividad}
                                            </span>
                                          </div>
                                        </div>
                                        <div
                                          className="
                                        hidden
                                        sm:flex sm:items-center
                                        sm:justify-between
                                      "
                                        >
                                          <div className="flex flex-col gap-1">
                                            <div className="flex items-center gap-2">
                                              <span
                                                className="
                                              text-xs text-muted-foreground
                                            "
                                              >
                                                Actividad {actIdx + 1}
                                              </span>
                                              <span
                                                className={`
                                              inline-flex items-center
                                              rounded-full border px-2.5 py-0.5
                                              text-xs font-semibold
                                              ${
                                                actividadCompletada
                                                  ? `
                                                    border-transparent
                                                    bg-green-500/20
                                                    text-green-400
                                                  `
                                                  : `
                                                    border-transparent
                                                    bg-blue-500/20 text-blue-400
                                                  `
                                              }
                                            `}
                                              >
                                                {estadoActividad}
                                              </span>
                                            </div>
                                            <div
                                              className="
                                            flex flex-wrap items-center gap-x-3
                                            gap-y-1
                                          "
                                            >
                                              <h4
                                                className="
                                              text-sm font-medium
                                              text-foreground
                                            "
                                              >
                                                {actividad.descripcion}
                                              </h4>
                                              {(actividad.startDate ||
                                                actividad.endDate) && (
                                                <div
                                                  className="
                                                flex items-center gap-3 text-xs
                                                text-muted-foreground
                                              "
                                                >
                                                  {actividad.startDate && (
                                                    <span
                                                      className="
                                                    flex items-center gap-1
                                                  "
                                                    >
                                                      <Calendar className="size-3" />
                                                      {formatActivityDate(
                                                        actividad.startDate
                                                      )}
                                                    </span>
                                                  )}
                                                  {actividad.startDate &&
                                                    actividad.endDate && (
                                                      <span>-</span>
                                                    )}
                                                  {actividad.endDate && (
                                                    <span
                                                      className="
                                                    flex items-center gap-1
                                                  "
                                                    >
                                                      <Clock className="size-3" />
                                                      {formatActivityDate(
                                                        actividad.endDate
                                                      )}
                                                    </span>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <ChevronDown
                                              className={`
                                            size-4 flex-shrink-0
                                            text-muted-foreground
                                            transition-transform
                                            ${
                                              expandedActivities[activityKey]
                                                ? 'rotate-180'
                                                : 'rotate-0'
                                            }
                                          `}
                                            />
                                          </div>
                                        </div>
                                      </button>

                                      {expandedActivities[activityKey] && (
                                        <div className="space-y-3 px-4 pb-4">
                                          <div className="rounded-lg bg-muted/30 p-3">
                                            <span
                                              className="
                                            mb-1 block text-xs font-medium
                                            text-muted-foreground
                                          "
                                            >
                                              Descripción
                                            </span>
                                            <textarea
                                              value={activityDescription}
                                              onChange={(event) =>
                                                setActivityDescriptions(
                                                  (prev) => ({
                                                    ...prev,
                                                    [activityKey]:
                                                      event.target.value,
                                                  })
                                                )
                                              }
                                              readOnly={!isEditingDescription}
                                              className={`
                                            w-full rounded-md border
                                            border-border/60 bg-background/60
                                            px-3 py-2 text-sm text-foreground
                                            focus-visible:ring-2
                                            focus-visible:ring-ring
                                            focus-visible:outline-none
                                            ${
                                              isEditingDescription
                                                ? ''
                                                : `
                                                  cursor-not-allowed opacity-70
                                                `
                                            }
                                          `}
                                              rows={3}
                                              placeholder="Describe el entregable..."
                                            />
                                            {canUploadDeliverables && (
                                              <div className="mt-2 flex justify-end">
                                                <button
                                                  type="button"
                                                  onClick={async () => {
                                                    if (!isEditingDescription) {
                                                      setEditingDescriptions(
                                                        (prev) => ({
                                                          ...prev,
                                                          [activityKey]: true,
                                                        })
                                                      );
                                                      return;
                                                    }

                                                    if (!activityId) {
                                                      alert(
                                                        'Guarda el proyecto para generar la actividad antes de editar la descripción.'
                                                      );
                                                      return;
                                                    }

                                                    const success =
                                                      await handleDescriptionSave(
                                                        activityId,
                                                        activityDescription
                                                      );
                                                    if (success) {
                                                      setEditingDescriptions(
                                                        (prev) => ({
                                                          ...prev,
                                                          [activityKey]: false,
                                                        })
                                                      );
                                                    }
                                                  }}
                                                  disabled={
                                                    !activityId || isSaving
                                                  }
                                                  className="
                                                inline-flex h-8 items-center
                                                justify-center rounded-[12px]
                                                bg-[#22c4d3] px-3 text-xs
                                                font-semibold text-[#01152d]
                                                transition-colors
                                                hover:bg-[#1fb4c2]
                                                disabled:cursor-not-allowed
                                                disabled:opacity-70
                                              "
                                                >
                                                  {isSaving
                                                    ? 'Guardando...'
                                                    : isEditingDescription
                                                      ? 'Guardar Descripción'
                                                      : 'Editar Descripción'}
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                          <div className="rounded-lg bg-muted/30 p-3">
                                            <span
                                              className="
                                            mb-2 block text-xs font-medium
                                            text-muted-foreground
                                          "
                                            >
                                              Entrega
                                            </span>
                                            {canUploadDeliverables && (
                                              <label
                                                className="
                                              inline-flex h-9 cursor-pointer
                                              items-center gap-2 rounded-[13px]
                                              bg-[#22c4d3] px-3 text-sm
                                              font-medium text-[#01152d]
                                              transition-colors
                                              hover:bg-[#1fb4c2]
                                            "
                                              >
                                                <Upload className="size-4" />
                                                {isUploading
                                                  ? 'Subiendo...'
                                                  : 'Subir entregable'}
                                                <input
                                                  type="file"
                                                  className="hidden"
                                                  onChange={(event) => {
                                                    if (!activityId) {
                                                      alert(
                                                        'Guarda el proyecto para generar la actividad antes de subir un entregable.'
                                                      );
                                                      return;
                                                    }
                                                    const selectedFile =
                                                      event.target.files?.[0];
                                                    if (!selectedFile) return;
                                                    void handleDeliverableUpload(
                                                      activityId,
                                                      selectedFile,
                                                      activityDescription
                                                    );
                                                  }}
                                                />
                                              </label>
                                            )}
                                            {isUploading && (
                                              <div
                                                className="
                                              mt-3 rounded-lg border
                                              border-border/40 bg-background/60
                                              p-3
                                            "
                                              >
                                                <div
                                                  className="
                                                mb-2 flex items-center gap-2
                                                text-sm text-muted-foreground
                                              "
                                                >
                                                  <span
                                                    className="
                                                  size-2 animate-pulse
                                                  rounded-full bg-[#22c4d3]
                                                "
                                                  />
                                                  Subiendo archivo...{' '}
                                                  {uploadProgressValue}%
                                                </div>
                                                <Progress
                                                  value={uploadProgressValue}
                                                  className="h-2 w-full"
                                                />
                                              </div>
                                            )}
                                            {deliverableUrl && (
                                              <div
                                                className="
                                              mt-3 rounded-lg border
                                              border-green-500/20
                                              bg-green-500/10 p-3
                                            "
                                              >
                                                <div
                                                  className="
                                                mb-2 flex items-center
                                                justify-between
                                              "
                                                >
                                                  <span
                                                    className="
                                                  flex items-center gap-2
                                                  text-sm font-medium
                                                  text-green-400
                                                "
                                                  >
                                                    <CircleCheckBig className="size-4" />
                                                    Entregado
                                                  </span>
                                                  <div
                                                    className="
                                                  flex items-center gap-2
                                                "
                                                  >
                                                    {deliverableSubmittedAt && (
                                                      <span
                                                        className="
                                                      text-xs
                                                      text-muted-foreground
                                                    "
                                                      >
                                                        {formatDateTime(
                                                          deliverableSubmittedAt
                                                        )}
                                                      </span>
                                                    )}
                                                    {canUploadDeliverables && (
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          if (!activityId)
                                                            return;
                                                          void handleDeliverableRemove(
                                                            activityId
                                                          );
                                                        }}
                                                        disabled={
                                                          !activityId ||
                                                          isRemoving
                                                        }
                                                        className="
                                                      inline-flex h-7 items-center
                                                      justify-center
                                                      rounded-[10px] border
                                                      border-red-500/30
                                                      bg-red-500/10 px-2
                                                      text-[11px] font-semibold
                                                      text-red-300
                                                      transition-colors
                                                      hover:bg-red-500/20
                                                      disabled:cursor-not-allowed
                                                      disabled:opacity-70
                                                    "
                                                      >
                                                        {isRemoving
                                                          ? 'Quitando...'
                                                          : 'Quitar archivo'}
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                                <div
                                                  className="
                                                mb-2 flex items-center gap-2
                                                text-sm text-muted-foreground
                                              "
                                                >
                                                  <FileText className="size-4" />
                                                  {(activityId
                                                    ? deliverableOverrides[
                                                        activityId
                                                      ]?.name
                                                    : undefined) ??
                                                    actividad.deliverableName}
                                                </div>
                                                {activityDescription && (
                                                  <div
                                                    className="
                                                  mt-2 border-t
                                                  border-green-500/20 pt-2
                                                "
                                                  >
                                                    <span
                                                      className="
                                                    text-xs
                                                    text-muted-foreground
                                                  "
                                                    >
                                                      Retroalimentación:
                                                    </span>
                                                    <div className="mt-1">
                                                      {renderLimitedText(
                                                        activityDescription,
                                                        `activity-feedback-${activityKey}`,
                                                        'text-foreground'
                                                      )}
                                                    </div>
                                                  </div>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No hay objetivos específicos definidos aún.
                  </p>
                )}
              </div>
            )}
          </ActivitiesSectionPanel>

          <ActivitiesSectionPanel
            merged={isWorkspaceMenu}
            value="timeline"
            className="space-y-4"
          >
            <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
              <div
                className="
                mb-4 grid gap-3
                sm:grid-cols-[1fr_auto] sm:items-center
              "
              >
                <div className="flex items-center gap-3">
                  <div
                    className="
                    flex size-8 items-center justify-center rounded-lg
                    bg-purple-500/20
                  "
                  >
                    <Calendar className="size-4 text-purple-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">
                    Cronograma
                  </h3>
                </div>
                <div
                  className="
                  flex items-center gap-2
                  sm:justify-end
                "
                >
                  <div className="flex items-center gap-1 rounded-lg bg-muted/30 p-1">
                    {(['dias', 'semanas', 'meses'] as const).map((view) => (
                      <button
                        key={view}
                        type="button"
                        onClick={() => setTimelineView(view)}
                        className={`
                        inline-flex h-7 items-center justify-center gap-2
                        rounded-md px-3 text-xs font-medium whitespace-nowrap
                        ring-offset-background transition-colors
                        focus-visible:ring-2 focus-visible:ring-ring
                        focus-visible:ring-offset-2 focus-visible:outline-none
                        disabled:pointer-events-none disabled:opacity-50
                        ${
                          timelineView === view
                            ? `
                              bg-accent text-background
                              hover:bg-accent/90
                            `
                            : `
                              text-muted-foreground
                              hover:bg-accent hover:text-foreground
                            `
                        }
                      `}
                      >
                        {view === 'dias'
                          ? 'Días'
                          : view === 'semanas'
                            ? 'Semanas'
                            : 'Meses'}
                      </button>
                    ))}
                  </div>
                  {showEditControls && (
                    <button
                      type="button"
                      onClick={() => onEditSection?.(7, addedSections)}
                      className="
                      inline-flex size-8 items-center justify-center gap-2
                      rounded-md text-sm font-medium text-muted-foreground
                      transition-colors
                      hover:bg-accent hover:text-black
                      focus-visible:ring-2 focus-visible:ring-ring
                      focus-visible:ring-offset-2 focus-visible:outline-none
                      disabled:pointer-events-none disabled:opacity-50
                      [&_svg]:pointer-events-none [&_svg]:size-4
                      [&_svg]:shrink-0
                    "
                    >
                      <Pencil className="size-4" />
                    </button>
                  )}
                </div>
              </div>
              {(() => {
                const allRows = getTimelineRows();
                const timelineRows = allRows.filter(
                  (row) => row.startDate && row.endDate
                );
                const rangeStart = timelineRows.reduce<Date | null>(
                  (acc, row) =>
                    !row.startDate
                      ? acc
                      : acc
                        ? row.startDate < acc
                          ? row.startDate
                          : acc
                        : row.startDate,
                  null
                );
                const rangeEnd = timelineRows.reduce<Date | null>(
                  (acc, row) =>
                    !row.endDate
                      ? acc
                      : acc
                        ? row.endDate > acc
                          ? row.endDate
                          : acc
                        : row.endDate,
                  null
                );
                const columns = getTimelineColumns(
                  rangeStart,
                  rangeEnd,
                  timelineView
                );
                const columnWidth = 80;
                const gridWidth = Math.max(columns.length * columnWidth, 1);
                const msPerDay = 1000 * 60 * 60 * 24;
                const toUTCStart = (date: Date) =>
                  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
                const diffDays = (from: Date, to: Date) =>
                  Math.max(
                    0,
                    Math.floor((toUTCStart(to) - toUTCStart(from)) / msPerDay)
                  );
                const today = new Date();
                const todayUTC = new Date(
                  Date.UTC(
                    today.getUTCFullYear(),
                    today.getUTCMonth(),
                    today.getUTCDate()
                  )
                );

                const getStatusClass = (row: {
                  startDate: Date | null;
                  endDate: Date | null;
                  deliverableUrl?: string | null;
                  linkUrl?: string | null;
                }) => {
                  if (row.deliverableUrl || row.linkUrl) return 'bg-green-500';
                  if (!row.startDate || !row.endDate)
                    return 'bg-muted-foreground/50';
                  if (row.endDate < todayUTC) return 'bg-red-500';
                  if (row.startDate <= todayUTC && row.endDate >= todayUTC) {
                    return 'bg-accent';
                  }
                  return 'bg-muted-foreground/50';
                };

                if (timelineRows.length === 0) {
                  return (
                    <p className="text-sm text-muted-foreground">
                      No hay cronograma definido aún.
                    </p>
                  );
                }

                return (
                  <>
                    <div
                      className="
                      w-full max-w-full scrollbar-thin overflow-x-auto
                      [&::-webkit-scrollbar]:h-1.5
                      [&::-webkit-scrollbar-thumb]:rounded-full
                      [&::-webkit-scrollbar-thumb]:bg-border/50
                      hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/30
                      [&::-webkit-scrollbar-track]:bg-transparent
                    "
                    >
                      <div className="flex min-w-[720px]">
                        <div className="w-52 shrink-0 border-r border-border/30">
                          <div
                            className="
                            mb-2 flex h-10 items-end border-b border-border/50
                            pr-3 pb-2
                          "
                          >
                            <span
                              className="
                              text-xs font-medium text-muted-foreground
                            "
                            >
                              Actividad
                            </span>
                          </div>
                          <div className="space-y-2">
                            {timelineRows.map((row) => (
                              <div
                                key={row.key}
                                className="flex h-6 items-center pr-3"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-medium text-accent">
                                    {row.key}
                                  </span>
                                  <span
                                    className="
                                    max-w-[140px] truncate text-xs
                                    text-foreground
                                  "
                                    title={row.title}
                                  >
                                    {row.title}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex-1">
                          <div style={{ minWidth: gridWidth }}>
                            <div className="mb-2 flex h-10 border-b border-border/50">
                              {columns.map((column, index) => (
                                <div
                                  key={`${column.label}-${index}`}
                                  className="
                                  flex flex-col justify-end border-l
                                  border-border/30 px-1 pb-2 text-center
                                  first:border-l-0
                                "
                                  style={{ width: columnWidth }}
                                >
                                  <div
                                    className="
                                    truncate text-xs text-muted-foreground
                                  "
                                  >
                                    {column.label}
                                  </div>
                                  <div
                                    className="
                                    truncate text-xs font-medium text-foreground
                                  "
                                  >
                                    {column.sublabel}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <div className="space-y-2">
                              {timelineRows.map((row) => {
                                if (
                                  !row.startDate ||
                                  !row.endDate ||
                                  !rangeStart
                                ) {
                                  return null;
                                }
                                const startDate = row.startDate;
                                const endDate = row.endDate;
                                const getUnitRange = () => {
                                  if (timelineView === 'dias') {
                                    const offsetUnits = diffDays(
                                      rangeStart,
                                      startDate
                                    );
                                    const durationUnits =
                                      diffDays(startDate, endDate) + 1;
                                    return { offsetUnits, durationUnits };
                                  }

                                  if (timelineView === 'semanas') {
                                    const offsetDays = diffDays(
                                      rangeStart,
                                      startDate
                                    );
                                    const endOffsetDays = diffDays(
                                      rangeStart,
                                      endDate
                                    );
                                    const offsetUnits = Math.floor(
                                      offsetDays / 7
                                    );
                                    const durationUnits =
                                      Math.floor(endOffsetDays / 7) -
                                      offsetUnits +
                                      1;
                                    return { offsetUnits, durationUnits };
                                  }

                                  const rangeMonthIndex =
                                    rangeStart.getUTCFullYear() * 12 +
                                    rangeStart.getUTCMonth();
                                  const startIndex =
                                    startDate.getUTCFullYear() * 12 +
                                    startDate.getUTCMonth();
                                  const endIndex =
                                    endDate.getUTCFullYear() * 12 +
                                    endDate.getUTCMonth();
                                  const offsetUnits =
                                    startIndex - rangeMonthIndex;
                                  const durationUnits =
                                    endIndex - startIndex + 1;
                                  return { offsetUnits, durationUnits };
                                };

                                const { offsetUnits, durationUnits } =
                                  getUnitRange();
                                const leftPx = offsetUnits * columnWidth;
                                const widthPx = durationUnits * columnWidth;
                                return (
                                  <div
                                    key={`row-${row.key}`}
                                    className="
                                    group relative h-6 rounded bg-muted/20
                                  "
                                  >
                                    <div className="absolute inset-0 flex">
                                      {columns.map((_, index) => (
                                        <div
                                          key={`grid-${row.key}-${index}`}
                                          className="
                                          border-l border-border/20
                                          first:border-l-0
                                        "
                                          style={{ width: columnWidth }}
                                        />
                                      ))}
                                    </div>
                                    <div
                                      className={`
                                      absolute top-1 h-4 rounded-full
                                      transition-all
                                      group-hover:opacity-80
                                      ${getStatusClass(row)}
                                    `}
                                      title={`${row.title}: ${formatShortDate(
                                        startDate
                                      )} - ${formatShortDate(endDate)}`}
                                      style={{
                                        left: leftPx,
                                        width: widthPx,
                                      }}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div
                      className="
                      mt-4 flex flex-wrap items-center gap-4 border-t
                      border-border/50 pt-4
                    "
                    >
                      <span className="text-xs text-muted-foreground">
                        Estado:
                      </span>
                      <div className="flex items-center gap-1">
                        <div className="size-3 rounded-full bg-green-500" />
                        <span className="text-xs text-muted-foreground">
                          Completado
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="size-3 rounded-full bg-accent" />
                        <span className="text-xs text-muted-foreground">
                          En progreso
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="size-3 rounded-full bg-muted-foreground/50" />
                        <span className="text-xs text-muted-foreground">
                          Pendiente
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="size-3 rounded-full bg-red-500" />
                        <span className="text-xs text-muted-foreground">
                          Atrasado
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </ActivitiesSectionPanel>
        </ActivitiesPanelGroup>

        <TabsContent value="feedback">
          <ProjectFeedbackThread projectId={project.id} />
        </TabsContent>

        <TabsContent value="posts" className="space-y-4">
          <ProjectPostsTab
            projectId={project.id}
            projectName={project.name}
            canPublish={canEditProject}
          />
        </TabsContent>

        {showRepositoryTab && (
          <TabsContent value="repository" className="space-y-4">
            {canEditProject || project.repositoryUrl ? (
              <ProjectRepositoryPanel
                projectId={project.id}
                repositoryUrl={project.repositoryUrl ?? null}
                canEdit={canEditProject}
                showHeading={false}
              />
            ) : (
              <div
                className="
                  flex items-center gap-3 rounded-xl border border-border/50
                  bg-card/50 p-4 text-sm text-muted-foreground
                "
              >
                <GitBranch className="size-4 shrink-0" />
                <p>Este proyecto todavía no tiene un repositorio de GitHub.</p>
              </div>
            )}
          </TabsContent>
        )}

        {isWorkspaceMenu ? (
          <TabsContent value="files" className="space-y-4">
            <ProjectFilesTab
              groups={getProjectFileGroups()}
              canOpenFiles={canUploadDeliverables}
            />
          </TabsContent>
        ) : null}
      </Tabs>

      {/* Secciones Agregadas */}
      {Object.entries(addedSections).map(([sectionId, section]) => (
        <div
          key={sectionId}
          className="
            mt-4 rounded-xl border border-border/50 bg-card/50 p-4
            sm:p-5
          "
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-foreground">
              {section.name}
            </h3>
            {showEditControls && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onEditSection?.(8, addedSections)}
                  className="
                    inline-flex size-8 items-center justify-center gap-2
                    rounded-md text-sm font-medium text-muted-foreground
                    transition-colors
                    hover:bg-accent hover:text-black
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                  "
                  title="Editar sección en modal"
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSection(sectionId)}
                  disabled={isDeletingSection === sectionId}
                  className="
                    inline-flex size-8 items-center justify-center gap-2
                    rounded-md text-sm font-medium text-muted-foreground
                    transition-colors
                    hover:bg-accent hover:text-red-500
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-offset-2 focus-visible:outline-none
                    disabled:opacity-50
                  "
                  title="Eliminar sección"
                >
                  {isDeletingSection === sectionId ? '⏳' : '×'}
                </button>
              </div>
            )}
          </div>
          {section.content ? (
            renderLimitedText(
              section.content,
              `section-${sectionId}`,
              'text-muted-foreground'
            )
          ) : (
            <p className="text-muted-foreground">Sin contenido.</p>
          )}
        </div>
      ))}

      {/* Modal Agregar Sección */}
      {showEditControls && (
        <AddCustomSectionModal
          isOpen={showAddCustomModal}
          onClose={() => {
            setShowAddCustomModal(false);
            setPendingSection(null);
          }}
          onAdd={handleAddCustomSection}
          isLoading={isAddingSectionLoading}
          initialName={pendingSection?.name ?? ''}
          nameLocked={Boolean(pendingSection && !pendingSection.isCustom)}
          onGenerateDescription={handleGenerateSectionDescription}
        />
      )}

      <ModalIntegrantesProyectoInfo
        isOpen={showCollaboratorsModal}
        onClose={() => setShowCollaboratorsModal(false)}
        proyecto={proyectoInfo}
        isProjectOwner={canEditProject}
        onInvitationRemoved={() => {
          // Refrescar los datos de proyectos
          void mutate(`/api/estudiantes/projects`);
        }}
      />
    </section>
  );
}
