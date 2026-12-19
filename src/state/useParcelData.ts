// Charge en parallèle toutes les données publiques d'une parcelle.
import { useEffect, useMemo, useState } from 'react';
import type { Parcel } from '../api/cadastre';
import { reverseAddress } from '../api/geocode';
import { buildingsInParcel, type Building } from '../api/batiments';
import { zoningAt, type Zoning } from '../api/urbanisme';
import { risksAt, type RiskReport } from '../api/risques';
import { dpeNear, type Dpe } from '../api/dpe';
import { ventesAutour, type VentesResult } from '../api/ventes';
import { permisAutour, rueDe, type Permis } from '../api/permis';
import { geometryAreaM2, pointOnSurface, type LngLat } from '../geo/geometry';

export type Loadable<T> = { status: 'loading' } | { status: 'ok'; data: T } | { status: 'error'; message: string };

export type ParcelData = {
  parcelId: string;
  center: LngLat;
  computedAreaM2: number;
  address: Loadable<{ label: string; city?: string; point: LngLat } | null>;
  buildings: Loadable<Building[]>;
  zoning: Loadable<Zoning>;
  risks: Loadable<RiskReport>;
  dpe: Loadable<Dpe[]>;
  ventes: Loadable<VentesResult>;
  permis: Loadable<Permis[]>;
};

const loading = { status: 'loading' } as const;

export function useParcelData(parcel: Parcel | null): ParcelData | null {
  const initial = useMemo<ParcelData | null>(() => {
    if (!parcel) return null;
    const center = pointOnSurface(parcel.geometry) ?? (parcel.geometry.type === 'Polygon'
      ? (parcel.geometry.coordinates[0][0] as LngLat)
      : (parcel.geometry.coordinates[0][0][0] as LngLat));
    return {
      parcelId: parcel.idu,
      center,
      computedAreaM2: geometryAreaM2(parcel.geometry),
      address: loading,
      buildings: loading,
      zoning: loading,
      risks: loading,
      dpe: loading,
      ventes: loading,
      permis: loading,
    };
  }, [parcel]);
  const [snapshot, setSnapshot] = useState<{ request: ParcelData; data: ParcelData } | null>(null);

  useEffect(() => {
    if (!parcel || !initial) return;
    const { center } = initial;
    let alive = true;
    const run = <K extends 'address' | 'buildings' | 'zoning' | 'risks' | 'dpe' | 'ventes' | 'permis'>(
      key: K,
      p: Promise<ParcelData[K] extends Loadable<infer T> ? T : never>,
    ) => {
      const publish = (value: Loadable<unknown>) => {
        if (!alive) return;
        setSnapshot(previous => ({
          request: initial,
          data: { ...(previous?.request === initial ? previous.data : initial), [key]: value },
        }));
      };
      p.then(data => publish({status:'ok', data}), (e: unknown) =>
        publish({status:'error', message:e instanceof Error ? e.message : 'Erreur'}));
    };

    const addr = reverseAddress(center);
    run('address', addr);
    run('buildings', buildingsInParcel(parcel.geometry));
    run('zoning', zoningAt(center, parcel.codeInsee, parcel.geometry));
    run('risks', risksAt(center));
    // Les DPE sont géolocalisés à l'adresse : on cherche autour de l'adresse la plus proche.
    run('ventes', ventesAutour(center, 500));
    run('dpe', addr.then((a) => alive ? dpeNear(a?.point ?? center, a ? 25 : 60) : []));
    run('permis', addr.then((a) => alive ? permisAutour(parcel.codeInsee, parcel.section, parcel.numero, rueDe(a?.label)) : []));

    return () => {
      alive = false;
    };
  }, [parcel, initial]);

  return snapshot?.request === initial ? snapshot.data : initial;
}
