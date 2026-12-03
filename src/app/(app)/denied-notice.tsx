/** Komunikat po przekierowaniu z sekcji bez uprawnień (parametr `?brak-dostepu=`). */
export function DeniedNotice({ show }: { show: unknown }) {
  if (!show) return null;
  return (
    <p role="alert" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      Nie masz dostępu do tej sekcji. Jeśli jest Ci potrzebna, poproś administratora o zmianę uprawnień.
    </p>
  );
}
