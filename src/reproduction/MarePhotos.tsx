import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { community, uploadHorseImage } from "../components/community/api";
import { prepareStablePhoto, uploadStablePhoto } from "../components/stablePhoto";
import { apiRaw } from "../api";
import type { BarnHorse } from "../barnInventory";
import { marePhotoUrl } from "./marePhoto";
import {
  blobToDataUrl,
  readStoredCollar,
  readStoredPhoto,
  recipSubjectId,
  subscribeMarePhotos,
  writeStoredCollar,
  writeStoredPhoto,
} from "./marePhotoStore";
import type { Mare } from "./types";

type CoverMap = Record<string, string | null>;

type MarePhotosValue = {
  stableId: string;
  photoFor: (horseId: string | null | undefined, mare?: Mare | null) => string | null;
  recipPhotoFor: (horseId: string | null | undefined, label: string | null | undefined) => string | null;
  collarFor: (subjectId: string) => string | null;
  uploadMarePhoto: (mare: Mare, file: File) => Promise<void>;
  uploadRecipPhoto: (horseId: string | null, label: string, file: File, mare?: Mare | null) => Promise<void>;
  saveCollar: (subjectId: string, collar: string) => Promise<void>;
  mareById: (horseId: string | null | undefined) => Mare | null;
};

const MarePhotosContext = createContext<MarePhotosValue | null>(null);

export function MarePhotosProvider({
  stableId,
  mares,
  recips,
  barn,
  apiPatchMare,
  onBarnReload,
  children,
}: {
  stableId: string;
  mares: Mare[];
  recips: Mare[];
  barn: BarnHorse[];
  apiPatchMare?: (horseId: string, body: Record<string, unknown>) => Promise<unknown>;
  onBarnReload?: () => void;
  children: ReactNode;
}) {
  const [tick, setTick] = useState(0);
  const [covers, setCovers] = useState<CoverMap>({});
  const allMares = useMemo(() => {
    const map = new Map<string, Mare>();
    for (const mare of [...mares, ...recips]) map.set(mare.memberHorseId, mare);
    return map;
  }, [mares, recips]);

  useEffect(() => subscribeMarePhotos(() => setTick((n) => n + 1)), []);

  useEffect(() => {
    const ids = [...new Set([...allMares.values()].map((mare) => mare.ownerHorseId).filter((id): id is string => !!id))];
    if (!ids.length) return;
    let gone = false;
    void Promise.all(
      ids.map(async (id) => {
        try {
          const body = await community.horse(id);
          return [id, body.horse.coverImageId ?? null] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ).then((rows) => {
      if (gone) return;
      setCovers((current) => {
        const next = { ...current };
        for (const [id, cover] of rows) next[id] = cover;
        return next;
      });
    });
    return () => {
      gone = true;
    };
  }, [allMares]);

  const barnById = useMemo(() => {
    const map = new Map<string, BarnHorse>();
    for (const horse of barn) map.set(horse.id, horse);
    return map;
  }, [barn]);

  const photoFor = useCallback(
    (horseId: string | null | undefined, mare?: Mare | null) => {
      if (!horseId) return null;
      const row = mare ?? allMares.get(horseId) ?? null;
      const barnHorse = barnById.get(horseId);
      const ownerId = row?.ownerHorseId ?? barnHorse?.ownerHorseId ?? null;
      return marePhotoUrl({
        reproPhotoUrl: readStoredPhoto(stableId, horseId),
        memberHorseId: horseId,
        photoVersion: barnHorse?.photoVersion ?? null,
        coverImageId: ownerId ? covers[ownerId] ?? null : null,
      });
    },
    [allMares, barnById, covers, stableId, tick],
  );

  const recipPhotoFor = useCallback(
    (horseId: string | null | undefined, label: string | null | undefined) => {
      const subject = recipSubjectId(horseId, label);
      if (horseId) {
        const stored = readStoredPhoto(stableId, subject);
        if (stored) return stored;
        return photoFor(horseId);
      }
      return subject ? readStoredPhoto(stableId, subject) : null;
    },
    [photoFor, stableId, tick],
  );

  const uploadMarePhoto = useCallback(
    async (mare: Mare, file: File) => {
      const blob = await prepareStablePhoto(file);
      const dataUrl = await blobToDataUrl(blob);
      writeStoredPhoto(stableId, mare.memberHorseId, dataUrl);
      try {
        await apiRaw(`/api/workspace/reproduction/mares/${encodeURIComponent(mare.memberHorseId)}/photo`, {
          method: "POST",
          headers: { "Content-Type": "image/jpeg", "X-Stayblz-Stable": stableId },
          body: blob,
        });
      } catch {
        /* Reproduction photo route may not be on this database yet. */
      }
      try {
        await uploadStablePhoto(stableId, mare.memberHorseId, file);
        onBarnReload?.();
      } catch {
        if (mare.ownerHorseId) {
          try {
            const saved = await uploadHorseImage(mare.ownerHorseId, file);
            setCovers((current) => ({ ...current, [mare.ownerHorseId!]: saved.coverImageId }));
          } catch {
            /* Local Reproduction photo still shows. */
          }
        }
      }
    },
    [onBarnReload, stableId],
  );

  const uploadRecipPhoto = useCallback(
    async (horseId: string | null, label: string, file: File, mare?: Mare | null) => {
      const blob = await prepareStablePhoto(file);
      const dataUrl = await blobToDataUrl(blob);
      const subject = recipSubjectId(horseId, label);
      if (subject) writeStoredPhoto(stableId, subject, dataUrl);
      if (mare) {
        await uploadMarePhoto(mare, file);
        return;
      }
      if (horseId) {
        try {
          await uploadStablePhoto(stableId, horseId, file);
          onBarnReload?.();
        } catch {
          /* Local recip photo still shows. */
        }
      }
    },
    [onBarnReload, stableId, uploadMarePhoto],
  );

  const saveCollar = useCallback(
    async (subjectId: string, collar: string) => {
      writeStoredCollar(stableId, subjectId, collar);
      const mare = allMares.get(subjectId);
      if (mare && apiPatchMare) {
        try {
          await apiPatchMare(subjectId, { recipNotes: collar.trim() });
        } catch {
          /* Collar stays on this device until the backend stores it. */
        }
      }
    },
    [allMares, apiPatchMare, stableId],
  );

  const value = useMemo<MarePhotosValue>(
    () => ({
      stableId,
      photoFor,
      recipPhotoFor,
      collarFor: (subjectId) => readStoredCollar(stableId, subjectId) || allMares.get(subjectId)?.recipNotes || null,
      uploadMarePhoto,
      uploadRecipPhoto,
      saveCollar,
      mareById: (horseId) => (horseId ? allMares.get(horseId) ?? null : null),
    }),
    [allMares, photoFor, recipPhotoFor, saveCollar, stableId, tick, uploadMarePhoto, uploadRecipPhoto],
  );

  return <MarePhotosContext.Provider value={value}>{children}</MarePhotosContext.Provider>;
}

export function useMarePhotos() {
  const value = useContext(MarePhotosContext);
  if (!value) throw new Error("Mare photos need the Reproduction photo provider.");
  return value;
}
