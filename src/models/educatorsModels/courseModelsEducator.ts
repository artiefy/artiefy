import { and, count, eq, isNotNull, ne as neq, sum } from 'drizzle-orm';
import { db } from '~/server/db/index';
import {
  categories,
  certificates,
  certificationTypes,
  courseCourseTypes,
  courses,
  courseTypes,
  enrollments,
  lessons,
  materias,
  modalidades,
  nivel,
  scheduleOptions,
  spaceOptions,
  users,
} from '~/server/db/schema';
import { deleteForumByCourseId } from './forumAndPosts'; // Importar la función para eliminar foros
import { deleteLessonsByCourseId } from './lessonsModels'; // Importar la función para eliminar lecciones
import { deleteParametroByCourseId } from './parametrosModels'; // Importar la función para eliminar parámetros

export interface Lesson {
  id: number;
  title: string;
  duration: number;
  description: string | null;
  courseId: number;
  createdAt: string | number | Date;
  updatedAt: string | number | Date;
}

export interface Category {
  id: number;
  name: string;
  description: string | null;
}
export interface Nivel {
  id: number;
  name: string;
  description: string | null;
}

export interface Modalidad {
  id: number;
  name: string;
  description: string | null;
}

export interface Course {
  id: number;
  title: string;
  description: string;
  coverImageKey: string;
  categoryid: number | null;
  modalidadesid: number | null;
  nivelid: number | null;
  rating: number;
  instructor: string; // Changed from instructorId
  creatorId: string;
  createdAt: string | number | Date;
  updatedAt: string | number | Date;
}

interface CreateCourseData {
  title: string;
  description: string;
  coverImageKey: string;
  coverVideoCourseKey?: string;
  categoryid: number;
  modalidadesid: number;
  nivelid: number;
  instructors: string[]; // Array de IDs de instructores (many-to-many)
  creatorId: string;
  courseTypeId?: number | null;
  individualPrice?: number | null; // <-- AGREGADO
}

interface ApiError {
  message: string;
  code?: string;
}

function isApiError(error: unknown): error is ApiError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as ApiError).message === 'string'
  );
}

export async function createCourse(data: CreateCourseData) {
  try {
    if (!data.instructors || data.instructors.length === 0) {
      throw new Error('Al menos un instructor es requerido');
    }

    // 👇 le damos tipo explícito
    const normalizedTypes: number[] = Array.isArray(data.courseTypeId)
      ? data.courseTypeId
      : [];

    let finalCourseTypeId: number | null = null;
    let finalPrice: number | null = null;

    if (normalizedTypes.length === 1) {
      finalCourseTypeId = normalizedTypes[0];
      if (finalCourseTypeId === 4) {
        finalPrice = data.individualPrice ?? 0;
      }
    } else if (normalizedTypes.length > 1) {
      finalCourseTypeId = null; // Para tabla intermedia
      if (normalizedTypes.includes(4)) {
        finalPrice = data.individualPrice ?? 0;
      }
    }

    if (normalizedTypes.includes(4) && finalPrice !== null && finalPrice < 0) {
      throw new Error(
        'Individual price must be a non-negative number for course type 4'
      );
    }

    const createdCourse = await db
      .insert(courses)
      .values({
        title: data.title,
        description: data.description,
        coverImageKey: data.coverImageKey,
        coverVideoCourseKey: data.coverVideoCourseKey,
        categoryid: data.categoryid,
        modalidadesid: data.modalidadesid,
        nivelid: data.nivelid,
        instructor: data.instructors[0] ?? '', // Primer instructor por compatibilidad
        creatorId: data.creatorId,
        courseTypeId: finalCourseTypeId,
        individualPrice: normalizedTypes.includes(4) ? finalPrice : null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()
      .then((res) => res[0]);

    console.log('✅ Curso creado:', createdCourse);

    // Insertar relaciones instructor-curso en course_instructors
    if (createdCourse?.id && data.instructors.length > 0) {
      const { courseInstructors } = await import('~/server/db/schema');

      await db.insert(courseInstructors).values(
        data.instructors.map((instructorId) => ({
          courseId: createdCourse.id,
          instructorId,
          createdAt: new Date(),
        }))
      );
      console.log(
        `➡ ${data.instructors.length} instructor(es) asociado(s) al curso ${createdCourse.id}`
      );
    }

    // Si hay múltiples tipos, insertamos en tabla intermedia
    if (normalizedTypes.length > 1 && createdCourse?.id) {
      for (const idTypesPrograms of normalizedTypes) {
        await db.insert(courseCourseTypes).values({
          courseId: createdCourse.id,
          courseTypeId: idTypesPrograms,
        });
        console.log(
          `➡ Asociado tipo ${idTypesPrograms} al curso ${createdCourse.id}`
        );
      }
    }

    return createdCourse;
  } catch (error) {
    console.error('❌ Database error creating course:', error);
    throw error;
  }
}

// Obtener todos los cursos de un profesor
export const getCoursesByUserId = async (userId: string) => {
  return db
    .select({
      id: courses.id,
      title: courses.title,
      description: courses.description,
      coverImageKey: courses.coverImageKey,
      categoryid: categories.name,
      modalidadesid: modalidades.name,
      nivelid: nivel.name,
      instructor: courses.instructor, // Keep using instructor for now
      rating: courses.rating,
      creatorId: courses.creatorId,
      createdAt: courses.createdAt,
      updatedAt: courses.updatedAt,
    })
    .from(courses)
    .leftJoin(categories, eq(courses.categoryid, categories.id))
    .leftJoin(modalidades, eq(courses.modalidadesid, modalidades.id))
    .leftJoin(nivel, eq(courses.nivelid, nivel.id))
    .where(eq(courses.creatorId, userId));
};

// Obtener el número total de estudiantes inscritos en un curso
export const getTotalStudents = async (course_id: number): Promise<number> => {
  const result = await db
    .select({ totalStudents: count() })
    .from(enrollments)
    .where(eq(enrollments.courseId, course_id));
  return result[0]?.totalStudents ?? 0;
};

// Obtener todas las lecciones de un curso
export const getLessonsByCourseId = async (courseId: number) => {
  return db
    .select({
      id: lessons.id,
      title: lessons.title,
      duration: lessons.duration,
      description: lessons.description,
      courseId: lessons.courseId,
      createdAt: lessons.createdAt,
      updatedAt: lessons.updatedAt,
    })
    .from(lessons)
    .where(eq(lessons.courseId, courseId));
};

//obtener duracion total de todas las clases por courseId
export const getTotalDuration = async (courseId: number) => {
  const result = await db
    .select({ totalDuration: sum(lessons.duration) })
    .from(lessons)
    .where(eq(lessons.courseId, courseId));
  return result[0]?.totalDuration ?? 0;
};

// Obtener un curso por ID
export const getCourseById = async (courseId: number) => {
  try {
    const course = await db
      .select({
        id: courses.id,
        title: courses.title,
        subtitle: courses.subtitle,
        description: courses.description,
        coverImageKey: courses.coverImageKey,
        categoryid: courses.categoryid,
        modalidadesid: courses.modalidadesid,
        nivelid: courses.nivelid,
        rating: courses.rating,
        instructor: courses.instructor,
        creatorId: courses.creatorId,
        createdAt: courses.createdAt,
        updatedAt: courses.updatedAt,
        courseTypeId: courses.courseTypeId,
        isActive: courses.isActive,
        individualPrice: courses.individualPrice,
        instructorName: users.name,
        instructorEmail: users.email,
        coverVideoCourseKey: courses.coverVideoCourseKey,
        certificationTypeId: courses.certificationTypeId,
        scheduleOptionId: courses.scheduleOptionId,
        spaceOptionId: courses.spaceOptionId,
        horario: courses.horario,
        espacios: courses.espacios,
      })
      .from(courses)
      .leftJoin(users, eq(courses.instructor, users.id))
      .where(eq(courses.id, courseId))
      .then((rows) => rows[0]);

    if (!course) {
      console.error(`❌ Curso con ID ${courseId} no encontrado.`);
      return null;
    }

    // Obtener los nombres adicionales
    const category = course.categoryid
      ? await db
          .select({ name: categories.name })
          .from(categories)
          .where(eq(categories.id, course.categoryid))
          .then((rows) => rows[0]?.name ?? null)
      : null;

    const modalidad = course.modalidadesid
      ? await db
          .select({ name: modalidades.name })
          .from(modalidades)
          .where(eq(modalidades.id, course.modalidadesid))
          .then((rows) => rows[0]?.name ?? null)
      : null;

    const nivelName = course.nivelid
      ? await db
          .select({ name: nivel.name })
          .from(nivel)
          .where(eq(nivel.id, course.nivelid))
          .then((rows) => rows[0]?.name ?? null)
      : null;

    // 🔍 Obtener tipos de curso desde la tabla intermedia (junction table)
    let courseTypeRows = await db
      .select({ name: courseTypes.name, id: courseTypes.id })
      .from(courseCourseTypes)
      .innerJoin(
        courseTypes,
        eq(courseCourseTypes.courseTypeId, courseTypes.id)
      )
      .where(eq(courseCourseTypes.courseId, courseId));

    console.log(
      `🔍 [getCourseById] courseTypeRows desde junction para ${courseId}:`,
      courseTypeRows.length,
      courseTypeRows
    );

    // 🔄 Fallback: si no hay en junction table, usar el valor antiguo de courseTypeId
    if (courseTypeRows.length === 0 && course.courseTypeId) {
      console.log(
        `⚠️ No hay registros en junction para curso ${courseId}, usando courseTypeId antiguo: ${course.courseTypeId}`
      );
      const oldTypeRow = await db
        .select({ name: courseTypes.name, id: courseTypes.id })
        .from(courseTypes)
        .where(eq(courseTypes.id, course.courseTypeId));

      console.log(`✅ oldTypeRow encontrado:`, oldTypeRow);
      if (oldTypeRow.length > 0) {
        courseTypeRows = oldTypeRow;
      }
    }

    const courseTypeIds = courseTypeRows.map((row) => row.id);
    const courseTypeNames = courseTypeRows.map((row) => row.name);
    const courseTypeName =
      courseTypeNames.length > 0 ? courseTypeNames.join(', ') : null;

    console.log(
      `📌 [getCourseById] courseTypeIds finales:`,
      courseTypeIds,
      `courseTypeName:`,
      courseTypeName
    );

    const certificationTypeName = course.certificationTypeId
      ? ((
          await db
            .select({ name: certificationTypes.name })
            .from(certificationTypes)
            .where(eq(certificationTypes.id, course.certificationTypeId))
        )[0]?.name ?? null)
      : null;

    const scheduleOptionName = course.scheduleOptionId
      ? ((
          await db
            .select({ name: scheduleOptions.name })
            .from(scheduleOptions)
            .where(eq(scheduleOptions.id, course.scheduleOptionId))
        )[0]?.name ?? null)
      : null;

    const spaceOptionName = course.spaceOptionId
      ? ((
          await db
            .select({ name: spaceOptions.name })
            .from(spaceOptions)
            .where(eq(spaceOptions.id, course.spaceOptionId))
        )[0]?.name ?? null)
      : null;

    // ✅ Obtener todos los instructores desde courseInstructors
    const { courseInstructors } = await import('~/server/db/schema');
    const instructorsData = await db
      .select({
        instructorId: courseInstructors.instructorId,
        instructorName: users.name,
      })
      .from(courseInstructors)
      .leftJoin(users, eq(courseInstructors.instructorId, users.id))
      .where(eq(courseInstructors.courseId, courseId));

    const instructors = instructorsData.map((i) => i.instructorId);
    const instructorNames = instructorsData
      .map((i) => i.instructorName)
      .filter(Boolean)
      .join(', ');

    const totalStudents = await getTotalStudents(courseId);

    const result = {
      ...course,
      instructors, // Array de IDs de instructores
      instructor: instructorNames || 'Sin instructor', // Nombres concatenados para display
      instructorEmail: course.instructorEmail ?? 'No disponible',
      categoryName: category,
      modalidadName: modalidad,
      nivelName,
      courseTypeName,
      courseTypeIds, // Array de IDs para el formulario
      certificationTypeName,
      scheduleOptionName,
      spaceOptionName,
      scheduleOptionId: course.scheduleOptionId,
      spaceOptionId: course.spaceOptionId,
      horario: course.horario || course.scheduleOptionId, // Usar campo antiguo si existe, sino el nuevo
      espacios: course.espacios || course.spaceOptionId, // Usar campo antiguo si existe, sino el nuevo
      totalStudents,
    };

    console.log('🎓 Retornando curso con:', {
      certificationTypeId: course.certificationTypeId,
      certificationTypeName,
      scheduleOptionId: course.scheduleOptionId,
      scheduleOptionName,
      spaceOptionId: course.spaceOptionId,
      spaceOptionName,
      courseTypeIds,
      courseTypeName,
      horario: course.horario,
      espacios: course.espacios,
    });

    return result;
  } catch (err: unknown) {
    console.error(
      `❌ Error al obtener el curso con ID ${courseId}:`,
      err instanceof Error ? err.message : 'Error desconocido'
    );
    return null;
  }
};

// Obtener todos los cursos
// En courseModelsEducator.ts, reemplaza getAllCourses:

export const getAllCourses = async () => {
  const { courseInstructors } = await import('~/server/db/schema');

  const rawCourses = await db
    .select({
      id: courses.id,
      title: courses.title,
      description: courses.description,
      coverImageKey: courses.coverImageKey,
      categoryid: categories.name,
      modalidadesid: modalidades.name,
      nivelid: nivel.name,
      instructor: courses.instructor,
      creatorId: courses.creatorId,
      createdAt: courses.createdAt,
      updatedAt: courses.updatedAt,
      isActive: courses.isActive,
    })
    .from(courses)
    .leftJoin(categories, eq(courses.categoryid, categories.id))
    .leftJoin(nivel, eq(courses.nivelid, nivel.id))
    .leftJoin(modalidades, eq(courses.modalidadesid, modalidades.id));

  // Enriquecer cada curso con sus instructores de la tabla intermedia
  return Promise.all(
    rawCourses.map(async (course) => {
      const instructorRows = await db
        .select({
          instructorId: courseInstructors.instructorId,
          name: users.name,
        })
        .from(courseInstructors)
        .leftJoin(users, eq(courseInstructors.instructorId, users.id))
        .where(eq(courseInstructors.courseId, course.id));

      const instructorName =
        instructorRows.length > 0
          ? instructorRows.map((r) => r.name ?? r.instructorId).join(', ')
          : (course.instructor ?? 'Sin instructor');

      return {
        ...course,
        instructor: instructorName,
        instructorName,
      };
    })
  );
};

// Actualizar un curso
export const updateCourse = async (
  courseId: number,
  updateData: {
    title?: string;
    subtitle?: string;
    description?: string;
    coverImageKey?: string;
    categoryid?: number;
    modalidadesid?: number;
    nivelid?: number;
    instructor?: string;
    rating?: number;
    isActive?: boolean;
    coverVideoCourseKey?: string;
    individualPrice?: number | null;
    courseTypeId?: number[];
    scheduleOptionId?: number | null;
    spaceOptionId?: number | null;
    certificationTypeId?: number | null;
    idTypesCourses?: number | null;
  }
) => {
  try {
    // 🔄 Sincroniza courseTypeId en tabla intermedia si existe
    let mainCourseTypeId: number | null = null;
    if (
      updateData.courseTypeId !== undefined &&
      Array.isArray(updateData.courseTypeId)
    ) {
      // ✅ Primero SIEMPRE borra relaciones anteriores (permite limpiar)
      await db
        .delete(courseCourseTypes)
        .where(eq(courseCourseTypes.courseId, courseId));

      // Filtra valores null, undefined y 0 (valores inválidos)
      const validTypeIds = updateData.courseTypeId.filter(
        (idTypesPrograms) =>
          idTypesPrograms !== null &&
          idTypesPrograms !== undefined &&
          idTypesPrograms !== 0 &&
          Number.isFinite(idTypesPrograms)
      );

      // Si hay IDs válidos, crea nuevas relaciones
      if (validTypeIds.length > 0) {
        await db.insert(courseCourseTypes).values(
          validTypeIds.map((idTypesPrograms) => ({
            courseId,
            courseTypeId: idTypesPrograms,
          }))
        );
        // ✅ Guardar el primer tipo como tipo principal en la tabla courses (legacy)
        mainCourseTypeId = validTypeIds[0];
      }
      // ✅ Si validTypeIds está vacío, ya se borraron todas las relaciones y courseTypeId será null
    }

    // 🧼 Elimina courseTypeId del objeto updateData (no se guarda directamente)
    const { courseTypeId, ...rest } = updateData;

    const cleanedData = Object.fromEntries(
      Object.entries(rest).filter(([_, v]) => v !== undefined)
    );
    // Luego forzar visibility explícitamente:
    if ('visibility' in rest) {
      cleanedData.visibility = rest.visibility as
        | string
        | number
        | boolean
        | null;
    }

    console.log('📝 [updateCourse] cleanedData (sin undefined):', cleanedData);

    // ⏱️ Agrega updatedAt y courseTypeId (si fue procesado)
    const dataToUpdate = {
      ...cleanedData,
      updatedAt: new Date(),
      ...(mainCourseTypeId !== null && { courseTypeId: mainCourseTypeId }),
      ...(mainCourseTypeId === null &&
        updateData.courseTypeId !== undefined && { courseTypeId: null }),
    };

    console.log(
      '📝 [updateCourse] dataToUpdate (con updatedAt y courseTypeId):',
      dataToUpdate
    );
    console.log('📝 [updateCourse] courseId:', courseId);

    // 📝 Actualiza el curso
    const result = await db
      .update(courses)
      .set(dataToUpdate)
      .where(eq(courses.id, courseId))
      .returning();

    console.log('✅ [updateCourse] resultado:', result);

    return result[0];
  } catch (error) {
    console.error('❌ Error al actualizar el curso:', error);
    throw error;
  }
};

export async function updateMateria(
  id: number,
  data: { courseid: number; title?: string; description?: string }
) {
  try {
    const existingMateria = await db
      .select()
      .from(materias)
      .where(eq(materias.id, id))
      .limit(1)
      .then((res) => res[0]);

    if (!existingMateria) {
      console.warn(`⚠️ No se encontró la materia con ID: ${id}`);
      return;
    }

    // 🔁 Si ya tiene mismo courseId, omitir
    if (existingMateria.courseid === data.courseid) {
      console.log(
        `⏭️ Materia ID ${existingMateria.id} ya tiene el mismo courseId ${data.courseid}, se omite`
      );
      return;
    }

    // 🔎 Validar si ya existe duplicado exacto
    const yaExiste = await db
      .select()
      .from(materias)
      .where(
        and(
          eq(materias.title, existingMateria.title.trim()),
          eq(materias.programaId, existingMateria.programaId ?? 0),
          eq(materias.courseid, data.courseid)
        )
      )
      .then((r) => r.length > 0);

    // 🛠️ Si no tiene courseid → actualizar directamente
    if (!existingMateria.courseid) {
      await db
        .update(materias)
        .set({ courseid: data.courseid })
        .where(eq(materias.id, id));

      console.log(
        `✅ Materia actualizada ID ${existingMateria.id} → courseId: ${data.courseid}`
      );
    }
    // 🧬 Si ya tenía otro courseId → clonar si no existe
    else if (!yaExiste) {
      await db.insert(materias).values({
        title: existingMateria.title,
        description: existingMateria.description ?? '',
        courseid: data.courseid,
        ...(existingMateria.programaId
          ? { programaId: existingMateria.programaId }
          : {}),
      });

      console.log(
        `📋 Materia duplicada desde ID ${existingMateria.id} → nuevo courseId: ${data.courseid}`
      );
    } else {
      console.log(
        `⏭️ Ya existe una materia con mismo título, programa y courseId. Se omite duplicado.`
      );
    }

    // 🔁 Propagar a otras materias con mismo título y diferente courseId
    const materiasIguales = await db
      .select()
      .from(materias)
      .where(
        and(
          eq(materias.title, existingMateria.title),
          neq(materias.id, existingMateria.id),
          isNotNull(materias.programaId),
          neq(materias.courseid, data.courseid)
        )
      );

    for (const materia of materiasIguales) {
      // 🛑 Si ya tiene ese courseId → omitir
      if (materia.courseid === data.courseid) {
        console.log(
          `⏭️ Materia ID ${materia.id} ya tiene courseId ${data.courseid}, se omite`
        );
        continue;
      }

      // 🧠 Verifica que no exista ya una clonada
      const yaExisteRelacionada = await db
        .select({ id: materias.id })
        .from(materias)
        .where(
          and(
            eq(materias.title, materia.title),
            eq(materias.programaId, materia.programaId ?? 0),
            eq(materias.courseid, data.courseid)
          )
        )
        .then((r) => r.length > 0);

      if (!yaExisteRelacionada) {
        await db.insert(materias).values({
          title: materia.title,
          description: materia.description ?? '',
          ...(materia.programaId ? { programaId: materia.programaId } : {}),
          courseid: data.courseid,
        });

        console.log(
          `🧬 Materia relacionada duplicada desde ID ${materia.id} → nuevo courseId: ${data.courseid}`
        );
      } else {
        console.log(
          `⏭️ Materia ID ${materia.id} ya fue clonada previamente para courseId ${data.courseid}, se omite`
        );
      }
    }
    // ✅ Clonar la materia a todos los programas donde ya existe, si no está aún en el nuevo curso
    const programasConEsaMateria = await db
      .selectDistinct({ programaId: materias.programaId })
      .from(materias)
      .where(
        and(
          eq(materias.title, existingMateria.title),
          isNotNull(materias.programaId)
        )
      );

    for (const { programaId } of programasConEsaMateria) {
      if (!programaId) continue;

      const yaExisteEnCurso = await db
        .select()
        .from(materias)
        .where(
          and(
            eq(materias.title, existingMateria.title),
            eq(materias.programaId, programaId),
            eq(materias.courseid, data.courseid)
          )
        )
        .then((r) => r.length > 0);

      if (!yaExisteEnCurso) {
        await db.insert(materias).values({
          title: existingMateria.title,
          description: existingMateria.description ?? '',
          programaId,
          courseid: data.courseid,
        });

        console.log(
          `📚 Materia '${existingMateria.title}' clonada para programaId ${programaId} y courseId ${data.courseid}`
        );
      }
    }
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error('❌ Error al procesar materia:', error.message);
    } else {
      console.error('❌ Error desconocido al procesar materia:', error);
    }
    throw new Error('Error al procesar la materia');
  }
}

// Eliminar un curso y sus datos asociado
export const deleteCourse = async (courseId: number) => {
  console.log('[🔄] Iniciando eliminación del curso:', courseId);

  try {
    // [1] Eliminar inscripciones
    console.log('[1] 🧾 Eliminando enrollments...');
    await db.delete(enrollments).where(eq(enrollments.courseId, courseId));

    // [2] Eliminar parámetros y dependencias
    console.log('[2] ⚙️ Eliminando parámetros y dependencias...');
    await deleteParametroByCourseId(courseId);

    // [3] Eliminar foros del curso
    console.log('[3] 💬 Eliminando foro...');
    await deleteForumByCourseId(courseId);

    // [4] Eliminar lecciones del curso
    console.log('[4] 📚 Eliminando lecciones...');
    await deleteLessonsByCourseId(courseId);

    // [5] Eliminar registros en courseCourseTypes
    console.log('[5] 🗂️ Eliminando courseCourseTypes...');
    await db
      .delete(courseCourseTypes)
      .where(eq(courseCourseTypes.courseId, courseId));
    console.log('[5.1] 🎓 Eliminando certificados...');
    await db.delete(certificates).where(eq(certificates.courseId, courseId)); // 🧠 El fix
    // [6] Eliminar curso
    console.log('[6] 🗑️ Eliminando curso...');
    await db.delete(courses).where(eq(courses.id, courseId));

    console.log('[✅] Curso eliminado exitosamente:', courseId);
    return { success: true };
  } catch (error) {
    console.error('❌ Error final al eliminar curso:', error);
    throw error;
  }
};
// Obtener los cursos en los que el usuario está inscrito
export const getCoursesByUserIdSimplified = async (userId: string) => {
  try {
    // Realiza la consulta para obtener los cursos en los que el usuario está inscrito
    const coursesData = await db
      .select({
        id: courses.id,
        title: courses.title,
        description: courses.description,
        coverImageKey: courses.coverImageKey, // Asegúrate de que este campo existe
      })
      .from(courses)
      .innerJoin(enrollments, eq(enrollments.courseId, courses.id)) // Realiza el join con la tabla de enrollments
      .where(eq(enrollments.userId, userId)); // Filtra por el userId en la tabla de enrollments

    // Verifica los datos obtenidos de la consulta

    // Si no se obtienen cursos, retornar un array vacío
    if (coursesData.length === 0) {
      return [];
    }

    // De lo contrario, devolver los cursos
    return coursesData;
  } catch (error) {
    const errorMessage = isApiError(error)
      ? error.message
      : 'Unknown error occurred';
    throw new Error(`Error al obtener los cursos: ${errorMessage}`);
  }
};

export const getModalidadById = async (modalidadId: number) => {
  return db
    .select({
      id: modalidades.id,
      name: modalidades.name,
      description: modalidades.description,
    })
    .from(modalidades)
    .where(eq(modalidades.id, modalidadId))
    .then((rows) => rows[0]);
};

export const getCoursesByUser = async (userId: string) => {
  const { courseInstructors } = await import('~/server/db/schema');

  // Query 1: cursos donde instructor (campo texto) = userId
  const byDirectField = await db
    .select({
      id: courses.id,
      title: courses.title,
      description: courses.description,
      coverImageKey: courses.coverImageKey,
      categoryid: categories.name,
      modalidadesid: modalidades.name,
      nivelid: nivel.name,
      instructor: courses.instructor,
      rating: courses.rating,
      creatorId: courses.creatorId,
      createdAt: courses.createdAt,
      updatedAt: courses.updatedAt,
    })
    .from(courses)
    .leftJoin(categories, eq(courses.categoryid, categories.id))
    .leftJoin(modalidades, eq(courses.modalidadesid, modalidades.id))
    .leftJoin(nivel, eq(courses.nivelid, nivel.id))
    .where(eq(courses.instructor, userId));

  // Query 2: cursos donde el userId está en courseInstructors (tabla intermedia)
  const byJunctionTable = await db
    .select({
      id: courses.id,
      title: courses.title,
      description: courses.description,
      coverImageKey: courses.coverImageKey,
      categoryid: categories.name,
      modalidadesid: modalidades.name,
      nivelid: nivel.name,
      instructor: courses.instructor,
      rating: courses.rating,
      creatorId: courses.creatorId,
      createdAt: courses.createdAt,
      updatedAt: courses.updatedAt,
    })
    .from(courses)
    .innerJoin(courseInstructors, eq(courseInstructors.courseId, courses.id))
    .leftJoin(categories, eq(courses.categoryid, categories.id))
    .leftJoin(modalidades, eq(courses.modalidadesid, modalidades.id))
    .leftJoin(nivel, eq(courses.nivelid, nivel.id))
    .where(eq(courseInstructors.instructorId, userId));

  // Merge ambos resultados eliminando duplicados por id
  const allCourses = [...byDirectField, ...byJunctionTable];
  const seen = new Set<number>();
  return allCourses.filter((course) => {
    if (seen.has(course.id)) return false;
    seen.add(course.id);
    return true;
  });
};
