import Link from "next/link";
import { SiteHeader, SiteFooter } from "../components/site-shell";
import { supabaseUrl, supabaseAnonKey, publicFileUrl } from "../lib/supabase";
import { mergeDestaque, DEFAULT_HOME_DESTAQUE, type HomeDestaque } from "../lib/home-content";
import { homeJsonLd } from "../lib/seo";
import { associationConfig } from "../lib/association-config";
import "./public.css";
import "./home.css";

/* ------------------------------------------------------------------ tipos */
type Post = {
  id: string;
  titulo: string;
  slug: string;
  resumo: string | null;
  imagem_url: string | null;
  published_at: string;
};

type Sponsor = { id: string; nome: string; logo_url: string; website: string | null };

type Stats = { atletas_ativos: number; categorias: number; anos_atuacao: number; premios: number };

type Game = {
  id: string;
  adversario: string;
  escudo_adversario_url: string | null;
  fase_rodada: string | null;
  data_jogo: string;
  local: string | null;
  cidade: string | null;
  casa_fora: "casa" | "fora";
  status: string;
  placar_nosso: number | null;
  placar_adversario: number | null;
  competicao: { nome: string } | null;
};

/* ------------------------------------------------------------------ dados */
const headers = { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` };

async function get<T>(path: string, fallback: T, revalidate = 30): Promise<T> {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers, next: { revalidate } });
    if (res.ok) return (await res.json()) as T;
  } catch (e) {
    console.error(`Erro ao carregar ${path.split("?")[0]}:`, e);
  }
  return fallback;
}

const GAME_FIELDS =
  "id,adversario,escudo_adversario_url,fase_rodada,data_jogo,local,cidade,casa_fora,status,placar_nosso,placar_adversario,competicao:competitions(nome)";

async function getHome() {
  const agora = encodeURIComponent(new Date().toISOString());
  const [settings, posts, sponsors, stats, ultimo, proximo] = await Promise.all([
    get<{ chave: string; valor: unknown }[]>("site_settings?select=chave,valor&chave=in.(home_destaque)", []),
    get<Post[]>("posts?select=id,titulo,slug,resumo,imagem_url,published_at&status=eq.published&order=published_at.desc&limit=7", []),
    get<Sponsor[]>("sponsors?select=id,nome,logo_url,website&ativo=eq.true&order=ordem.asc", []),
    get<Stats[]>("estatisticas?select=atletas_ativos,categorias,anos_atuacao,premios&limit=1", []),
    get<Game[]>(`games?select=${GAME_FIELDS}&status=eq.encerrado&order=data_jogo.desc&limit=1`, [], 60),
    get<Game[]>(`games?select=${GAME_FIELDS}&status=in.(agendado,andamento)&data_jogo=gte.${agora}&order=data_jogo.asc&limit=1`, [], 60),
  ]);
  let destaque: HomeDestaque = DEFAULT_HOME_DESTAQUE;
  try {
    destaque = mergeDestaque(settings as never);
  } catch {
    /* mantém o padrão */
  }
  return { destaque, posts, sponsors, stats: stats[0] ?? null, ultimo: ultimo[0] ?? null, proximo: proximo[0] ?? null };
}

/* ------------------------------------------------------------------ utilidades */
const fmtData = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", ...opts });

const fmtHora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function sigla(nome: string) {
  const s = nome
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return s || nome.slice(0, 3).toUpperCase();
}

function Escudo({ nos, nome, url }: { nos?: boolean; nome: string; url?: string | null }) {
  if (nos) return <img className="hm-crest" src="/logo-saf.svg" alt="SAF Talismã" />;
  if (url) return <img className="hm-crest" src={publicFileUrl(url)} alt={nome} />;
  return <span className="hm-crest hm-crest-txt">{sigla(nome)}</span>;
}

/* ------------------------------------------------------------------ blocos */
function Placar({ jogo, tipo }: { jogo: Game | null; tipo: "ultimo" | "proximo" }) {
  const rotulo = tipo === "ultimo" ? "Último resultado" : "Próximo jogo";
  if (!jogo) {
    return (
      <div className={`hm-match hm-match-empty ${tipo === "proximo" ? "is-next" : ""}`}>
        <span className="hm-match-label">{rotulo}</span>
        <strong>{tipo === "proximo" ? "Nada agendado no momento" : "Sem resultados registrados"}</strong>
        <small>A agenda sai primeiro no Instagram da associação.</small>
      </div>
    );
  }
  const fora = jogo.casa_fora === "fora";
  const encerrado = tipo === "ultimo" && jogo.placar_nosso !== null && jogo.placar_adversario !== null;
  const nosso = jogo.placar_nosso ?? 0;
  const deles = jogo.placar_adversario ?? 0;
  const resultado = !encerrado ? "" : nosso > deles ? "Vitória" : nosso < deles ? "Derrota" : "Empate";
  const esq = fora ? { nome: jogo.adversario, url: jogo.escudo_adversario_url, nos: false } : { nome: "SAF Talismã", nos: true };
  const dir = fora ? { nome: "SAF Talismã", nos: true } : { nome: jogo.adversario, url: jogo.escudo_adversario_url, nos: false };
  const lugar = [jogo.local, jogo.cidade].filter(Boolean).join(", ");
  return (
    <div className={`hm-match ${tipo === "proximo" ? "is-next" : ""}`}>
      <div className="hm-match-head">
        <span className="hm-match-label">{rotulo}</span>
        <span className="hm-match-comp">{[jogo.competicao?.nome, jogo.fase_rodada].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="hm-match-body">
        <div className="hm-team">
          <Escudo nos={esq.nos} nome={esq.nome} url={"url" in esq ? esq.url : null} />
          <b>{esq.nome}</b>
        </div>
        {encerrado ? (
          <div className="hm-score">
            <strong>
              {fora ? deles : nosso}
              <i>:</i>
              {fora ? nosso : deles}
            </strong>
            <span className={`hm-res hm-res-${resultado.toLowerCase()}`}>{resultado}</span>
          </div>
        ) : (
          <div className="hm-score hm-score-vs">
            <strong>VS</strong>
            <span>{fmtHora(jogo.data_jogo)}</span>
          </div>
        )}
        <div className="hm-team">
          <Escudo nos={dir.nos} nome={dir.nome} url={"url" in dir ? dir.url : null} />
          <b>{dir.nome}</b>
        </div>
      </div>
      <div className="hm-match-foot">
        <span>{fmtData(jogo.data_jogo, { weekday: "long", day: "2-digit", month: "long" })}</span>
        {lugar && <span>{lugar}</span>}
      </div>
    </div>
  );
}

const EQUIPES = [
  ["Sub-13", "Primeiros passos, grandes sonhos."],
  ["Sub-15", "Talento que ganha forma."],
  ["Adulto", "Nossa força em quadra."],
  ["Feminino", "Elas mudam o jogo."],
];

const FAIXA = ["Sub-13", "Sub-15", "Adulto", "Feminino", "Arapoti", "Campos Gerais do Paraná", `Desde ${associationConfig.founded}`];

/* ------------------------------------------------------------------ página */
export default async function Home() {
  const { destaque, posts, sponsors, stats, ultimo, proximo } = await getHome();
  const [principal, ...demais] = posts;
  const lateral = demais.slice(0, 3);
  const grade = demais.slice(3, 6);
  const anos = stats?.anos_atuacao || new Date().getFullYear() - associationConfig.founded;

  return (
    <main className="hm">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: homeJsonLd() }} />
      <SiteHeader active="/" />

      {/* 1. Destaque editorial: a notícia mais recente abre o site */}
      <section className="hm-top">
        <div className="hm-top-texture" aria-hidden="true" />
        <div className="shell hm-top-grid">
          {principal ? (
            <>
              <div className="hm-lead">
                <span className="hm-kicker">Em destaque · {fmtData(principal.published_at, { day: "2-digit", month: "long" })}</span>
                <h1 className={principal.titulo.length > 70 ? "is-long" : principal.titulo.length > 45 ? "is-mid" : ""}>
                  <Link href={`/noticias/${principal.slug}`}>{principal.titulo}</Link>
                </h1>
                {principal.resumo && <p>{principal.resumo.length > 220 ? principal.resumo.slice(0, 217) + "…" : principal.resumo}</p>}
                <Link className="hm-btn" href={`/noticias/${principal.slug}`}>
                  Ler a matéria
                </Link>
              </div>
              <Link href={`/noticias/${principal.slug}`} className="hm-lead-media" aria-hidden="true" tabIndex={-1}>
                {principal.imagem_url ? (
                  <img src={publicFileUrl(principal.imagem_url)} alt="" />
                ) : (
                  <span className="hm-lead-fallback">SAF</span>
                )}
              </Link>
            </>
          ) : (
            <div className="hm-lead">
              <span className="hm-kicker">{destaque.eyebrow}</span>
              <h1>{destaque.titulo.replace(/\n/g, " ")}</h1>
              <p>{destaque.subtitulo}</p>
            </div>
          )}
        </div>

        {lateral.length > 0 && (
          <div className="shell hm-more">
            {lateral.map((p) => (
              <Link key={p.id} href={`/noticias/${p.slug}`} className="hm-more-item">
                {p.imagem_url && <img src={publicFileUrl(p.imagem_url)} alt="" />}
                <div>
                  <small>{fmtData(p.published_at, { day: "2-digit", month: "short" })}</small>
                  <b>{p.titulo}</b>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 2. Jogos */}
      <section className="hm-games" id="jogos">
        <div className="shell">
          <div className="hm-head hm-head-dark">
            <h2>Jogos</h2>
            <Link href="/jogos">Agenda e resultados</Link>
          </div>
          <div className="hm-games-grid">
            <Placar jogo={ultimo} tipo="ultimo" />
            <Placar jogo={proximo} tipo="proximo" />
          </div>
        </div>
      </section>

      {/* 3. Faixa correndo */}
      <div className="hm-ticker" aria-hidden="true">
        <div className="hm-ticker-track">
          {[0, 1].map((k) => (
            <span key={k}>
              {FAIXA.map((t) => (
                <em key={t}>
                  {t}
                  <i>★</i>
                </em>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* 4. Mais notícias */}
      {grade.length > 0 && (
        <section className="hm-news">
          <div className="shell">
            <div className="hm-head">
              <h2>Mais notícias</h2>
              <Link href="/noticias">Todas as notícias</Link>
            </div>
            <div className="hm-news-grid">
              {grade.map((p) => (
                <Link key={p.id} href={`/noticias/${p.slug}`} className="hm-card">
                  <div className="hm-card-media">
                    {p.imagem_url ? <img src={publicFileUrl(p.imagem_url)} alt="" /> : <span>SAF</span>}
                  </div>
                  <small>{fmtData(p.published_at, { day: "2-digit", month: "long", year: "numeric" })}</small>
                  <h3>{p.titulo}</h3>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. Equipes */}
      <section className="hm-teams">
        <div className="shell">
          <div className="hm-head hm-head-dark">
            <h2>Nossas equipes</h2>
            <Link href="/sobre">Conheça o projeto</Link>
          </div>
          <div className="hm-teams-grid">
            {EQUIPES.map(([nome, frase], i) => (
              <Link key={nome} href="/jogos" className="hm-team-card">
                <span className="hm-outline">{String(i + 1).padStart(2, "0")}</span>
                <h3>{nome}</h3>
                <p>{frase}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. A associação */}
      <section className="hm-club">
        <div className="shell hm-club-grid">
          <div className="hm-big-number" aria-label={`${anos} anos de história`}>
            <strong>{anos}</strong>
            <span>anos formando atletas em {associationConfig.location.split(",")[0]}</span>
          </div>
          <div className="hm-club-copy">
            <span className="hm-kicker">A associação</span>
            <h2>Esporte que forma gente, dentro e fora da quadra.</h2>
            <p>
              A {associationConfig.name} desenvolve atletas desde {associationConfig.founded} com disciplina, respeito e espírito de
              equipe, nas categorias de base, no adulto e no feminino.
            </p>
            {stats && (stats.atletas_ativos || stats.premios) ? (
              <div className="hm-stats">
                {stats.atletas_ativos ? (
                  <div>
                    <strong>{stats.atletas_ativos}</strong>
                    <span>atletas</span>
                  </div>
                ) : null}
                {stats.categorias ? (
                  <div>
                    <strong>{stats.categorias}</strong>
                    <span>categorias</span>
                  </div>
                ) : null}
                {stats.premios ? (
                  <div>
                    <strong>{stats.premios}</strong>
                    <span>títulos</span>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="hm-club-links">
              <Link className="hm-btn" href="/sobre">
                Nossa história
              </Link>
              <Link className="hm-link" href="/transparencia">
                Transparência
              </Link>
              <Link className="hm-link" href="/diretoria">
                Diretoria
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Parceiros */}
      <section className="hm-partners">
        <div className="shell">
          <div className="hm-head">
            <h2>Quem joga junto</h2>
            <Link href="/patrocinadores">Todos os parceiros</Link>
          </div>
          {sponsors.length > 0 && (
            <div className="hm-logos">
              {sponsors.map((s) => (
                <a
                  key={s.id}
                  href={s.website || "/patrocinadores"}
                  target={s.website ? "_blank" : undefined}
                  rel={s.website ? "noreferrer" : undefined}
                  title={s.nome}
                >
                  <img src={publicFileUrl(s.logo_url)} alt={s.nome} />
                </a>
              ))}
            </div>
          )}
          <div className="hm-cta">
            <div>
              <h3>Sua marca na quadra com a base do esporte de Arapoti.</h3>
              <p>Patrocínio e apoio com prestação de contas pública na página de transparência.</p>
            </div>
            <Link className="hm-btn hm-btn-green" href="/patrocinadores">
              Seja parceiro
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
