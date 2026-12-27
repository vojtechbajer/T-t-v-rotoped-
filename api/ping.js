// Denně se dotkne databáze, protože Supabase zdarma uspává projekty po týdnu bez provozu.
const URL = "https://gukqqtixhufqlfspvuov.supabase.co/rest/v1/rpc/ping";
const KEY = "sb_publishable_W2nwrDcY_iSuZDDSxFEMyQ_bMHQ5dUm";

export async function GET() {
  const response = await fetch(URL, { method: "POST", headers: { apikey: KEY } });
  return new Response(response.ok ? "ok" : "chyba", { status: response.ok ? 200 : 502 });
}
