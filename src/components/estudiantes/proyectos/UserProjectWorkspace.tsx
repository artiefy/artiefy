'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import ProjectDetailView from '~/components/estudiantes/projects/ProjectDetailView';
import ModalResumen from '~/components/projects/Modals/ModalResumen';
import type { Project } from '~/types/project';

interface UserProjectWorkspaceProps {
  project: Project;
  /**
   * Only the owner edits. A visitor reaching a public project — or an invited
   * collaborator, who may upload deliverables but not rewrite the project —
   * gets the same view without `onEditSection`, which is what
   * `ProjectDetailView` requires to render its section controls.
   */
  canEdit?: boolean;
}

/**
 * Workspace for a courseless ("+ Nuevo proyecto") project created from
 * `/proyectos`. Reuses the same `ProjectDetailView` course-linked projects
 * get, wired to `ModalResumen` exactly like `ProjectsSection.tsx` does — the
 * pencil on each section reopens the 8-step wizard at that step, `projectId`
 * set so it EDITS this project instead of creating a new one.
 */
export function UserProjectWorkspace({
  project: initialProject,
  canEdit = true,
}: UserProjectWorkspaceProps) {
  const router = useRouter();
  const [project, setProject] = useState(initialProject);
  // `router.refresh()` (after a delivery or a wizard save) sends a new
  // project from the server; take it, or the page keeps showing the old one.
  const [serverProject, setServerProject] = useState(initialProject);
  if (initialProject !== serverProject) {
    setServerProject(initialProject);
    setProject(initialProject);
  }
  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState<number | undefined>(undefined);
  const [addedSections, setAddedSections] = useState<
    Record<string, { name: string; content: string }>
  >({});

  const handleEditSection = (
    step: number,
    sections?: Record<string, { name: string; content: string }>
  ) => {
    if (sections) {
      setAddedSections(sections);
    }
    setModalStep(step);
    setShowModal(true);
  };

  const handleModalClose = () => {
    setShowModal(false);
    setModalStep(undefined);
    // Re-sync with the server (sections, activities, etc. the wizard may
    // have saved through other endpoints) without a hard reload.
    router.refresh();
  };

  const applyProjectUpdate = (updated: Record<string, unknown>) => {
    const description =
      typeof updated.description === 'string' ? updated.description : undefined;
    const planteamiento =
      typeof updated.planteamiento === 'string'
        ? updated.planteamiento
        : undefined;
    const justificacion =
      typeof updated.justificacion === 'string'
        ? updated.justificacion
        : undefined;
    const objetivoGeneral =
      typeof updated.objetivo_general === 'string'
        ? updated.objetivo_general
        : undefined;
    const name = typeof updated.name === 'string' ? updated.name : undefined;
    const requirements =
      typeof updated.requirements === 'string'
        ? updated.requirements
        : undefined;
    const typeProject =
      typeof updated.type_project === 'string'
        ? updated.type_project
        : undefined;
    const categoryId =
      typeof updated.categoryId === 'number' ? updated.categoryId : undefined;
    const fechaInicio =
      typeof updated.fechaInicio === 'string' ? updated.fechaInicio : undefined;
    const fechaFin =
      typeof updated.fechaFin === 'string' ? updated.fechaFin : undefined;

    setProject((prev) => ({
      ...prev,
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(planteamiento !== undefined ? { planteamiento } : {}),
      ...(justificacion !== undefined ? { justificacion } : {}),
      ...(objetivoGeneral !== undefined
        ? { objetivo_general: objetivoGeneral }
        : {}),
      ...(requirements !== undefined ? { requirements } : {}),
      ...(typeProject !== undefined ? { type_project: typeProject } : {}),
      ...(categoryId !== undefined ? { categoryId } : {}),
      ...(fechaInicio !== undefined ? { fecha_inicio: fechaInicio } : {}),
      ...(fechaFin !== undefined ? { fecha_fin: fechaFin } : {}),
    }));
  };

  return (
    // `project-focus-main` lets the docked Artie chat reserve its width on
    // large screens (rule in globals.css).
    <div className="project-focus-main mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <ProjectDetailView
        project={project}
        sectionMenu="workspace"
        backHref="/proyectos"
        onEditSection={canEdit ? handleEditSection : undefined}
        addedSections={addedSections}
        onAddedSectionsChange={setAddedSections}
      />

      {canEdit ? (
        <ModalResumen
          isOpen={showModal}
          onClose={handleModalClose}
          initialStep={modalStep}
          titulo={project.name}
          description={project.description ?? ''}
          planteamiento={project.planteamiento}
          justificacion={project.justificacion ?? ''}
          objetivoGen={project.objetivo_general ?? ''}
          objetivosEsp={[]}
          categoriaId={project.categoryId}
          courseId={undefined}
          projectId={project.id}
          coverImageKey={project.coverImageKey ?? undefined}
          coverVideoKey={undefined}
          tipoProyecto={project.type_project}
          onUpdateProject={applyProjectUpdate}
          fechaInicio={project.fecha_inicio ?? ''}
          fechaFin={project.fecha_fin ?? ''}
          actividades={[]}
          responsablesPorActividad={{}}
          horasPorActividad={{}}
          setHorasPorActividad={() => {}}
          horasPorDiaProyecto={6}
          setHorasPorDiaProyecto={() => {}}
          tiempoEstimadoProyecto={0}
          addedSections={addedSections}
          onAddedSectionsChange={setAddedSections}
          setTiempoEstimadoProyecto={() => {}}
          onProjectCreated={() => {
            router.refresh();
          }}
          setObjetivosEsp={() => {}}
          setActividades={() => {}}
          onAnterior={() => {}}
          setPlanteamiento={() => {}}
          setJustificacion={() => {}}
          setObjetivoGen={() => {}}
          setObjetivosEspProp={() => {}}
        />
      ) : null}
    </div>
  );
}
