import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sync = vi.fn(async () => ({ synced: true }));
vi.mock("@/server/jobs", () => ({ runNbpSync: sync }));
const { POST } = await import("./route");

const req = (auth?: string) => new Request("http://x/api/jobs/nbp", { method: "POST", headers: auth ? { authorization: auth } : {} });

describe("POST /api/jobs/nbp – wywołanie z harmonogramu (Cloud Scheduler)", () => {
  beforeEach(() => sync.mockClear());
  afterEach(() => vi.unstubAllEnvs());

  it("bez ustawionego JOBS_SECRET endpoint jest wyłączony (404), nic nie uruchamia", async () => {
    vi.stubEnv("JOBS_SECRET", "");
    expect((await POST(req("Bearer cokolwiek"))).status).toBe(404);
    expect(sync).not.toHaveBeenCalled();
  });

  it("zły albo brakujący sekret → 401, nic nie uruchamia", async () => {
    vi.stubEnv("JOBS_SECRET", "s3kret-dlugi-1234567890");
    for (const a of [undefined, "Bearer zly", "s3kret-dlugi-1234567890", "Bearer s3kret-dlugi-123456789", "Bearer s3kret-dlugi-12345678901"]) {
      expect((await POST(req(a))).status, String(a)).toBe(401);
    }
    expect(sync).not.toHaveBeenCalled();
  });

  it("poprawny sekret → uruchamia pobranie kursów i zwraca wynik", async () => {
    vi.stubEnv("JOBS_SECRET", "s3kret-dlugi-1234567890");
    const r = await POST(req("Bearer s3kret-dlugi-1234567890"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, synced: true });
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("błąd pobierania → 500 (Scheduler ponowi próbę)", async () => {
    vi.stubEnv("JOBS_SECRET", "s3kret-dlugi-1234567890");
    sync.mockRejectedValueOnce(new Error("NBP nie odpowiada"));
    const r = await POST(req("Bearer s3kret-dlugi-1234567890"));
    expect(r.status).toBe(500);
  });

  it("sekret ze zmiennej z końcowym znakiem nowej linii (Secret Manager) działa", async () => {
    vi.stubEnv("JOBS_SECRET", "s3kret-dlugi-1234567890\n");
    expect((await POST(req("Bearer s3kret-dlugi-1234567890"))).status).toBe(200);
  });
});
