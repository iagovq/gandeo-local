-- Dictation is processed in memory; reject new audio archives in the document bucket.
update storage.buckets set allowed_mime_types = array(select mime from unnest(allowed_mime_types) mime where mime not like 'audio/%') where id='farm-documents' and allowed_mime_types is not null;
