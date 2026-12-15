-- 0026_calendar_events_and_sync.sql

-- Add a calendar_token to farms for external ICS synchronization
ALTER TABLE farms ADD COLUMN calendar_token UUID DEFAULT gen_random_uuid() UNIQUE;

-- Create table for custom user calendar events
CREATE TABLE custom_calendar_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    event_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- RLS for custom_calendar_events
ALTER TABLE custom_calendar_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Miembros pueden ver los eventos de la explotación"
    ON custom_calendar_events FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM farm_members
            WHERE farm_members.farm_id = custom_calendar_events.farm_id
            AND farm_members.user_id = auth.uid()
        )
    );

CREATE POLICY "Miembros editores pueden crear eventos"
    ON custom_calendar_events FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM farm_members
            WHERE farm_members.farm_id = custom_calendar_events.farm_id
            AND farm_members.user_id = auth.uid()
            AND farm_members.role IN ('owner', 'admin', 'member')
        )
    );

CREATE POLICY "Miembros editores pueden actualizar eventos"
    ON custom_calendar_events FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM farm_members
            WHERE farm_members.farm_id = custom_calendar_events.farm_id
            AND farm_members.user_id = auth.uid()
            AND farm_members.role IN ('owner', 'admin', 'member')
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM farm_members
            WHERE farm_members.farm_id = custom_calendar_events.farm_id
            AND farm_members.user_id = auth.uid()
            AND farm_members.role IN ('owner', 'admin', 'member')
        )
    );

CREATE POLICY "Solo administradores pueden eliminar eventos"
    ON custom_calendar_events FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM farm_members
            WHERE farm_members.farm_id = custom_calendar_events.farm_id
            AND farm_members.user_id = auth.uid()
            AND farm_members.role IN ('owner', 'admin')
        )
    );
