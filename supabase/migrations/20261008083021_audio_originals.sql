-- Preserve existing document formats and add private audio originals for human-reviewed transcription.
update storage.buckets set allowed_mime_types=(select array_agg(distinct mime) from unnest(
 coalesce(allowed_mime_types,array[]::text[]) || array['audio/ogg','audio/mpeg','audio/webm','audio/mp4','audio/wav']) mime)
where id='farm-documents' and allowed_mime_types is not null;
