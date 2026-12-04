import {
  Download,
  ExternalLink,
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileMusic,
  FileSpreadsheet,
  FileText,
  FileVideoCamera,
  FolderOpen,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

export interface ProjectFileEntry {
  key: string;
  name: string;
  url: string;
  /** Already formatted for display; empty when the date is unknown. */
  submittedLabel: string;
}

export interface ProjectFileGroup {
  key: string;
  activityTitle: string;
  files: ProjectFileEntry[];
}

interface ProjectFilesTabProps {
  groups: ProjectFileGroup[];
  /**
   * Owners and invited collaborators can open or download the files. A
   * read-only visitor gets the same list Entregas shows them (activity and
   * file name) without the actions.
   */
  canOpenFiles: boolean;
}

const ICON_BY_EXTENSION: Record<string, LucideIcon> = {
  pdf: FileText,
  doc: FileText,
  docx: FileText,
  txt: FileText,
  md: FileText,
  rtf: FileText,
  odt: FileText,
  ppt: FileText,
  pptx: FileText,
  xls: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  csv: FileSpreadsheet,
  ods: FileSpreadsheet,
  png: FileImage,
  jpg: FileImage,
  jpeg: FileImage,
  gif: FileImage,
  webp: FileImage,
  svg: FileImage,
  avif: FileImage,
  mp4: FileVideoCamera,
  mov: FileVideoCamera,
  webm: FileVideoCamera,
  mkv: FileVideoCamera,
  mp3: FileMusic,
  wav: FileMusic,
  ogg: FileMusic,
  m4a: FileMusic,
  zip: FileArchive,
  rar: FileArchive,
  '7z': FileArchive,
  tar: FileArchive,
  gz: FileArchive,
  js: FileCode,
  ts: FileCode,
  tsx: FileCode,
  jsx: FileCode,
  py: FileCode,
  html: FileCode,
  css: FileCode,
  json: FileCode,
};

const getFileExtension = (name: string) =>
  /\.([a-z0-9]+)$/iu.exec(name)?.[1]?.toLowerCase() ?? '';

/** Only http(s) links are rendered, never javascript: or data: URLs. */
const toSafeFileUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.href
      : null;
  } catch {
    return null;
  }
};

const FILE_ACTION_CLASS = `
  inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/50
  px-2.5 text-xs font-medium text-foreground transition-colors
  hover:border-primary/60 hover:bg-primary/10 hover:text-primary
  focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none
  motion-reduce:transition-none
`;

/**
 * "Archivos" tab of the user project workspace: every deliverable uploaded in
 * the project's activities, grouped under the activity it belongs to.
 */
export default function ProjectFilesTab({
  groups,
  canOpenFiles,
}: ProjectFilesTabProps) {
  const fileCount = groups.reduce(
    (total, group) => total + group.files.length,
    0
  );

  return (
    <div className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <div
          className="
            flex size-8 shrink-0 items-center justify-center rounded-lg
            bg-cyan-500/20
          "
        >
          <FolderOpen className="size-4 text-cyan-400" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-foreground">Archivos</h3>
          <p className="text-sm text-muted-foreground">
            {fileCount === 1 ? '1 archivo' : `${fileCount} archivos`} subidos en
            las actividades
          </p>
        </div>
      </div>

      {fileCount === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aún no hay archivos. Los archivos que subas en las actividades
          aparecerán aquí.
        </p>
      ) : (
        <div className="space-y-4">
          {!canOpenFiles ? (
            <p className="text-xs text-muted-foreground">
              Solo los integrantes del proyecto pueden abrir o descargar estos
              archivos.
            </p>
          ) : null}
          {groups.map((group) => (
            <div key={group.key} className="space-y-2">
              <h4 className="text-sm font-semibold text-pretty text-foreground">
                {group.activityTitle}
              </h4>
              <ul className="space-y-2">
                {group.files.map((file) => {
                  const extension = getFileExtension(file.name);
                  const Icon = ICON_BY_EXTENSION[extension] ?? File;
                  const safeUrl = canOpenFiles ? toSafeFileUrl(file.url) : null;

                  return (
                    <li
                      key={file.key}
                      className="
                        flex flex-col gap-3 rounded-lg border border-border/40
                        bg-muted/20 p-3
                        sm:flex-row sm:items-center sm:justify-between
                      "
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <Icon
                          className="mt-0.5 size-5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p
                            className="
                              text-sm font-medium [overflow-wrap:anywhere]
                              text-foreground
                            "
                          >
                            {file.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {extension ? extension.toUpperCase() : 'Archivo'}
                            {file.submittedLabel
                              ? ` · Subido el ${file.submittedLabel}`
                              : null}
                          </p>
                        </div>
                      </div>
                      {safeUrl ? (
                        <div className="flex shrink-0 items-center gap-2">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Ver ${file.name} (se abre en una pestaña nueva)`}
                            className={FILE_ACTION_CLASS}
                          >
                            <ExternalLink
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Ver
                          </a>
                          {/* Cross-origin files ignore `download`; the new tab
                              is the fallback so the click never navigates
                              away from the workspace. */}
                          <a
                            href={safeUrl}
                            download={file.name}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Descargar ${file.name}`}
                            className={FILE_ACTION_CLASS}
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                            Descargar
                          </a>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
