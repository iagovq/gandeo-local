-- Añadir estado IXP Ternera Gallega a los animales

CREATE TYPE animal_ixp_status AS ENUM ('none', 'pending', 'inscribed', 'rejected');

ALTER TABLE animals 
ADD COLUMN ixp_status animal_ixp_status NOT NULL DEFAULT 'none',
ADD COLUMN ixp_date date;

-- Add index for querying pending inscriptions quickly
CREATE INDEX IF NOT EXISTS idx_animals_ixp_status ON animals(ixp_status);
