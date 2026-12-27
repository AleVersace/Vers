"use client";

import { t, errorText } from "@/lib/i18n/store";

import { useLanguage } from "./LanguageToggle";
import { GateShell, GateSeal, GateProgress } from "./Gate";
import { TableIcon } from "./table/Ornaments";

import { onAuthStateChanged, type User } from "firebase/auth";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ensureSupabaseRole,
  getFirebaseAuth,
  signInWithGoogle,
  signOutFromVers,
} from "@/lib/firebase/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { beginLatestLoad, invalidateLatestLoad, isLatestLoad } from "@/lib/vers/realtime";
import {
  DEFAULT_HUD_THEME,
  readHudTheme,
  rememberLoginTheme,
  type HudThemeId,
} from "@/lib/vers/hud-themes";
import type { Campaign, CampaignChoice, CampaignRole, Membership } from "@/lib/vers/types";
import { VersTable } from "./VersTable";

type AppStatus = "auth-loading" | "signed-out" | "loading-campaigns" | "ready" | "error";

interface MembershipRow {
  campaign_id: string;
  user_id: string;
  role: CampaignRole;
  character_name: string | null;
  campaigns: Campaign | Campaign[] | null;
}

const normalizeCampaign = (relation: Campaign | Campaign[] | null): Campaign | null => {
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation;
};

export function VersApp() {
  useLanguage();
  const [status, setStatus] = useState<AppStatus>("auth-loading");
  const [user, setUser] = useState<User | null>(null);
  const [choices, setChoices] = useState<CampaignChoice[]>([]);
  const [selected, setSelected] = useState<CampaignChoice | null>(null);
  const [error, setError] = useState("");
  const [theme, setTheme] = useState<HudThemeId | null>(null);
  const loads = useRef(0);

  const confirmTheme = useCallback((uid: string, current: HudThemeId) => {
    // A table save can complete after the user has left the campaign.
    if (getFirebaseAuth().currentUser?.uid !== uid) return;
    setTheme(current);
    rememberLoginTheme(current);
  }, []);

  const loadCampaigns = useCallback(
    async (firebaseUser: User) => {
      const request = beginLatestLoad(loads);
      setStatus("loading-campaigns");
      setError("");

      try {
        const isAuthorized = await ensureSupabaseRole(firebaseUser);
        if (!isLatestLoad(loads, request)) return;
        if (!isAuthorized) {
          setTheme(DEFAULT_HUD_THEME);
          setChoices([]);
          setSelected(null);
          setStatus("ready");
          return;
        }

        const supabase = getSupabaseBrowserClient();
        const bootstrap = await supabase.rpc("bootstrap_current_user");
        if (!isLatestLoad(loads, request)) return;
        if (bootstrap.error) throw bootstrap.error;

        // Fetch just the finish alongside memberships. A slow or unavailable
        // preference must never block access to the user's campaigns.
        void supabase
          .from("app_users")
          .select("hudTheme:table_layout->>hudTheme")
          .eq("firebase_uid", firebaseUser.uid)
          .single()
          .then(
            ({ data, error }) => {
              if (!error && data && isLatestLoad(loads, request)) {
                confirmTheme(firebaseUser.uid, readHudTheme(data));
              }
            },
            () => undefined,
          );
        const result = await supabase
          .from("campaign_members")
          .select(
            "campaign_id,user_id,role,character_name,campaigns(id,name,description,player_scene_id)",
          )
          .eq("user_id", firebaseUser.uid);
        if (!isLatestLoad(loads, request)) return;
        if (result.error) throw result.error;

        const nextChoices = ((result.data ?? []) as unknown as MembershipRow[])
          .map((row) => {
            const campaign = normalizeCampaign(row.campaigns);
            if (!campaign) return null;
            const membership: Membership = {
              campaign_id: row.campaign_id,
              user_id: row.user_id,
              role: row.role,
              character_name: row.character_name,
            };
            return { campaign, membership };
          })
          .filter((choice): choice is CampaignChoice => Boolean(choice));

        setChoices(nextChoices);
        setSelected((current) => {
          if (!current) return null;
          return nextChoices.find((choice) => choice.campaign.id === current.campaign.id) ?? null;
        });
        setStatus("ready");
      } catch (reason) {
        if (!isLatestLoad(loads, request)) return;
        console.error(reason);
        setError(reason instanceof Error ? reason.message : "Non riesco a caricare le campagne.");
        setStatus("error");
      }
    },
    [confirmTheme],
  );

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      invalidateLatestLoad(loads);
      setUser(nextUser);
      setSelected(null);
      setChoices([]);
      setTheme(null);
      setError("");
      if (!nextUser) {
        setStatus("signed-out");
        return;
      }
      void loadCampaigns(nextUser);
    });
    return () => {
      unsubscribe();
      invalidateLatestLoad(loads);
    };
  }, [loadCampaigns]);

  const login = async () => {
    setError("");
    try {
      // The auth listener also runs after the popup. Bootstrap only once.
      await signInWithGoogle();
    } catch (reason) {
      if (getFirebaseAuth().currentUser) return;
      setError(reason instanceof Error ? reason.message : "Accesso Google non riuscito.");
      setStatus("signed-out");
    }
  };

  const logout = async () => {
    setSelected(null);
    await signOutFromVers();
  };

  if (selected && user) {
    return (
      <VersTable
        initialChoice={selected}
        initialHudTheme={theme ?? DEFAULT_HUD_THEME}
        onHudThemeConfirmed={confirmTheme}
        user={user}
        onBack={() => setSelected(null)}
        onLogout={logout}
      />
    );
  }

  return (
    <GateShell theme={theme ?? (status === "ready" || status === "error" ? DEFAULT_HUD_THEME : null)}>
      {status === "auth-loading" || status === "loading-campaigns" ? (
        <GateProgress
          title={status === "auth-loading" ? t("Apro il tavolo") : t("Carico le campagne")}
        />
      ) : status === "signed-out" ? (
        <div className="gate-state">
          <GateSeal />
          <span className="gate-kicker">{t("Tavolo virtuale privato")}</span>
          <h1>{t("Bentornato su Vers")}</h1>
          <p>{t("Accedi con l’account Google autorizzato per visualizzare le tue campagne.")}</p>
          <button className="google-button" onClick={() => void login()}>
            <svg width="24" height="24" viewBox="0 0 18 18" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.91c1.7-1.56 2.69-3.86 2.69-6.61Z"
              />
              <path
                fill="#34A853"
                d="M9 18c2.43 0 4.47-.81 5.95-2.19l-2.91-2.26c-.8.54-1.82.86-3.04.86a5.4 5.4 0 0 1-5.06-3.73H.93V13A9 9 0 0 0 9 18Z"
              />
              <path
                fill="#FBBC05"
                d="M3.94 10.68A5.4 5.4 0 0 1 3.67 9c0-.58.1-1.15.27-1.68V5H.93a9 9 0 0 0 0 8Z"
              />
              <path
                fill="#EA4335"
                d="M9 3.58c1.32 0 2.51.46 3.45 1.35l2.58-2.58A8.68 8.68 0 0 0 9 0 9 9 0 0 0 .93 5l3.01 2.32A5.4 5.4 0 0 1 9 3.58Z"
              />
            </svg>
            {t("Continua con Google")}
          </button>
          {error && (
            <p className="gate-error" role="alert">
              {errorText(error)}
            </p>
          )}
        </div>
      ) : status === "error" ? (
        <div className="gate-state compact">
          <GateSeal />
          <span className="gate-kicker danger">{t("ERRORE")}</span>
          <h1>{t("Il tavolo non risponde.")}</h1>
          <p role="alert">{errorText(error)}</p>
          <button className="primary-button" onClick={() => user && void loadCampaigns(user)}>
            {t("Riprova")}
          </button>
          <button className="text-button" onClick={() => void logout()}>
            {t("Esci")}
          </button>
        </div>
      ) : (
        <div className="campaign-gate">
          <div className="campaign-gate-heading">
            <div>
              <span className="gate-kicker">{t("Le tue campagne")}</span>
              <h1>{t("Continua una campagna")}</h1>
            </div>
            <button className="account-chip" onClick={() => void logout()}>
              {user?.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.photoURL} alt="" />
              ) : (
                <span>{user?.displayName?.slice(0, 1) ?? "A"}</span>
              )}
              <span>
                <strong>{user?.displayName ?? user?.email}</strong>
                <small>{t("Esci")}</small>
              </span>
            </button>
          </div>

          {choices.length === 0 ? (
            <div className="empty-campaigns">
              <TableIcon name="book" size={36} />
              <h2>{t("Nessuna campagna abilitata")}</h2>
              <p>
                {t("Il tuo account è valido. Il Master deve aggiungere la tua email a una campagna.")}
              </p>
            </div>
          ) : (
            <div className="campaign-cards">
              {choices.map((choice, index) => (
                <button
                  key={choice.campaign.id}
                  className="campaign-card"
                  onClick={() => {
                    // The table now owns profile reads and confirmed changes.
                    invalidateLatestLoad(loads);
                    setSelected(choice);
                  }}
                >
                  <span className="campaign-number" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="campaign-copy">
                    <small>
                      {choice.membership.role === "master"
                        ? t("MASTER")
                        : (choice.membership.character_name ?? t("PLAYER"))}
                    </small>
                    <strong>{choice.campaign.name}</strong>
                    <span>
                      {choice.campaign.description ?? t("Una campagna Vers pronta da giocare.")}
                    </span>
                  </span>
                  <TableIcon name="right" size={20} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </GateShell>
  );
}
