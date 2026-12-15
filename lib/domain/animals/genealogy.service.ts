import type { Animal } from '@/lib/domain/animals/animal.types';
import { createClient } from '@/lib/supabase/server';

export type GenealogyAnimalNode = {
  animalId: string | null;
  earTag: string | null;
  name: string | null;
  breed: string | null;
  birthDate: string | null;
};

export type AnimalGenealogy = {
  animal: GenealogyAnimalNode;
  mother: GenealogyAnimalNode | null;
  father: GenealogyAnimalNode | null;
  maternalGrandmother: GenealogyAnimalNode | null;
  descendants: GenealogyAnimalNode[];
};

type AnimalRow = {
  id: string;
  farm_id: string;
  lot_id: string | null;
  ear_tag: string | null;
  name: string | null;
  sex: Animal['sex'];
  breed: string | null;
  birth_date: string | null;
  entry_date: string | null;
  exit_date: string | null;
  status: Animal['status'];
  origin: string | null;
  mother_ear_tag: string | null;
  father_ear_tag: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type OffspringRow = {
  animals:
    | Pick<AnimalRow, 'id' | 'ear_tag' | 'name' | 'breed' | 'birth_date'>
    | Pick<AnimalRow, 'id' | 'ear_tag' | 'name' | 'breed' | 'birth_date'>[]
    | null;
};

type BirthOffspringLinkRow = {
  birth_id: string;
};

type BirthParentRow = {
  breeding_event_id: string | null;
  sire_id: string | null;
  sire_name: string | null;
  sire_ear_tag_snapshot: string | null;
};

type BreedingSireRow = Pick<BirthParentRow, 'sire_id' | 'sire_name'>;

const animalSelect = 'id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,created_by,created_at,updated_at';

function toNode(animal: Pick<AnimalRow, 'id' | 'ear_tag' | 'name' | 'breed' | 'birth_date'>): GenealogyAnimalNode {
  return {
    animalId: animal.id,
    earTag: animal.ear_tag,
    name: animal.name,
    breed: animal.breed,
    birthDate: animal.birth_date,
  };
}

function getAnimalRelation(value: OffspringRow['animals']) {
  return Array.isArray(value) ? value[0] : value;
}

async function findMother(
  supabase: Awaited<ReturnType<typeof createClient>>,
  farmId: string,
  animal: AnimalRow | null,
) {
  const motherEarTag = animal?.mother_ear_tag?.trim();

  if (motherEarTag) {
    const { data: motherByTag, error: motherError } = await supabase
      .from('animals')
      .select(animalSelect)
      .eq('farm_id', farmId)
      .ilike('ear_tag', motherEarTag)
      .maybeSingle();
    if (motherError) throw new Error(motherError.message);
    if (motherByTag) return motherByTag as AnimalRow;
  }

  if (!animal) return null;
  const { data: offspringLinks, error: linkError } = await supabase
    .from('birth_offspring')
    .select('birth_id')
    .eq('farm_id', farmId)
    .eq('animal_id', animal.id)
    .order('created_at', { ascending: false })
    .limit(1);
  if (linkError) throw new Error(linkError.message);
  const birthId = (offspringLinks as BirthOffspringLinkRow[] | null)?.[0]?.birth_id;
  if (!birthId) return null;

  const { data: birth, error: birthError } = await supabase
    .from('births')
    .select('mother_id')
    .eq('farm_id', farmId)
    .eq('id', birthId)
    .maybeSingle();
  if (birthError) throw new Error(birthError.message);
  const motherId = (birth as { mother_id: string } | null)?.mother_id;
  if (!motherId) return null;

  const { data: mother, error: motherError } = await supabase
    .from('animals')
    .select(animalSelect)
    .eq('farm_id', farmId)
    .eq('id', motherId)
    .maybeSingle();
  if (motherError) throw new Error(motherError.message);
  return mother as AnimalRow | null;
}

async function findDirectFather(supabase: Awaited<ReturnType<typeof createClient>>, farmId: string, animal: AnimalRow) {
  const fatherEarTag = animal.father_ear_tag?.trim();
  if (!fatherEarTag) return null;

  const { data, error } = await supabase
    .from('animals')
    .select(animalSelect)
    .eq('farm_id', farmId)
    .ilike('ear_tag', fatherEarTag)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return data
    ? toNode(data as AnimalRow)
    : { animalId: null, earTag: fatherEarTag, name: null, breed: null, birthDate: null };
}

async function findFather(
  supabase: Awaited<ReturnType<typeof createClient>>,
  farmId: string,
  animal: AnimalRow,
) {
  const directFather = await findDirectFather(supabase, farmId, animal);
  if (directFather) return directFather;

  const animalId = animal.id;
  const { data: offspringLinks, error: offspringLinkError } = await supabase
    .from('birth_offspring')
    .select('birth_id')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (offspringLinkError) {
    throw new Error(offspringLinkError.message);
  }

  const birthId = (offspringLinks as BirthOffspringLinkRow[] | null)?.[0]?.birth_id;
  if (!birthId) {
    return null;
  }

  const { data: birth, error: birthError } = await supabase
    .from('births')
    .select('breeding_event_id,sire_id,sire_name,sire_ear_tag_snapshot')
    .eq('farm_id', farmId)
    .eq('id', birthId)
    .maybeSingle();

  if (birthError) {
    throw new Error(birthError.message);
  }

  let sire = birth as BirthParentRow | null;
  if (!sire) return null;

  if (!sire.sire_id && !sire.sire_name && !sire.sire_ear_tag_snapshot && sire.breeding_event_id) {
    const { data: breedingEvent, error: breedingEventError } = await supabase
      .from('breeding_events')
      .select('sire_id,sire_name')
      .eq('farm_id', farmId)
      .eq('id', sire.breeding_event_id)
      .maybeSingle();
    if (breedingEventError) throw new Error(breedingEventError.message);
    if (breedingEvent) sire = { ...sire, ...(breedingEvent as BreedingSireRow) };
  }

  if (sire.sire_id) {
    const { data: sireAnimal, error: sireAnimalError } = await supabase
      .from('animals')
      .select(animalSelect)
      .eq('farm_id', farmId)
      .eq('id', sire.sire_id)
      .maybeSingle();

    if (sireAnimalError) {
      throw new Error(sireAnimalError.message);
    }

    if (sireAnimal) {
      return toNode(sireAnimal as AnimalRow);
    }
  }

  const externalSireName = sire.sire_name?.trim() || sire.sire_ear_tag_snapshot?.trim();
  return externalSireName
    ? { animalId: null, earTag: externalSireName, name: null, breed: null, birthDate: null }
    : null;
}

export async function getAnimalGenealogy(farmId: string, animalId: string): Promise<AnimalGenealogy> {
  const supabase = await createClient();
  const { data: animalData, error: animalError } = await supabase
    .from('animals')
    .select('id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,created_by,created_at,updated_at')
    .eq('farm_id', farmId)
    .eq('id', animalId)
    .single();

  if (animalError) {
    throw new Error(animalError.message);
  }

  const animal = animalData as AnimalRow;
  const mother = await findMother(supabase, farmId, animal);
  const father = await findFather(supabase, farmId, animal);
  const maternalGrandmother = await findMother(supabase, farmId, mother);

  const { data: birthData, error: birthError } = await supabase
    .from('births')
    .select('id')
    .eq('farm_id', farmId)
    .eq('mother_id', animalId);

  if (birthError) {
    throw new Error(birthError.message);
  }

  const birthIds = (birthData ?? []).map((birth) => birth.id);
  const { data: offspringData, error: offspringError } = birthIds.length > 0
      ? await supabase
          .from('birth_offspring')
          .select('animals:animals!birth_offspring_animal_farm_fk(id,ear_tag,name,breed,birth_date)')
          .eq('farm_id', farmId)
        .in('birth_id', birthIds)
    : { data: [], error: null };

  if (offspringError) {
    throw new Error(offspringError.message);
  }

  return {
    animal: toNode(animal),
    mother: mother ? toNode(mother) : null,
    father,
    maternalGrandmother: maternalGrandmother ? toNode(maternalGrandmother) : null,
    descendants: ((offspringData ?? []) as OffspringRow[])
      .map((row) => getAnimalRelation(row.animals))
      .filter((descendant): descendant is Pick<AnimalRow, 'id' | 'ear_tag' | 'name' | 'breed' | 'birth_date'> => Boolean(descendant))
      .map(toNode),
  };
}
