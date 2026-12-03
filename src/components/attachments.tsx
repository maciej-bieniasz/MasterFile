import type { attachments } from "@/db/schema";
import { deleteFileAction, uploadAction } from "@/app/(app)/pliki/actions";
import { ActionForm } from "./action-form";
import { Badge, Card } from "./ui";

type File = typeof attachments.$inferSelect;

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} kB`);

export function AttachmentsCard({
  entityType,
  entityId,
  files,
  canWrite,
  showVisibility,
  title = "Pliki i zdjęcia",
}: {
  entityType: string;
  entityId: string;
  files: File[];
  canWrite: boolean;
  showVisibility?: boolean;
  title?: string;
}) {
  return (
    <Card title={title}>
      <ul className="space-y-1 text-sm">
        {files.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">
              <a className="underline" href={`/api/pliki/${f.id}`} target="_blank" rel="noreferrer">
                {f.filename}
              </a>{" "}
              <span className="text-xs text-stone-500">{kb(f.size)}</span>{" "}
              {showVisibility && f.visibility === "contractor" && <Badge color="violet">widoczny dla podwykonawcy</Badge>}
            </span>
            {canWrite && (
              <form action={deleteFileAction.bind(null, entityType, entityId, f.id)}>
                <button className="text-xs text-red-700 underline">usuń</button>
              </form>
            )}
          </li>
        ))}
        {files.length === 0 && <li className="text-stone-500">Brak plików.</li>}
      </ul>
      {canWrite && (
        <ActionForm action={uploadAction.bind(null, entityType, entityId)} submitLabel="Wyślij" className="mt-3 space-y-2">
          <input type="file" name="file" multiple accept="image/*,application/pdf,.stl,.3dm,.obj" className="block w-full text-sm" />
          {showVisibility && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="visibility" value="contractor" /> pokaż podwykonawcom tego zlecenia
            </label>
          )}
        </ActionForm>
      )}
    </Card>
  );
}
