-- M9: Allow explicit per-messenger consent scopes in app.external_consents
ALTER TABLE app.external_consents DROP CONSTRAINT IF EXISTS external_consents_provider_scope_check;
ALTER TABLE app.external_consents ADD CONSTRAINT external_consents_provider_scope_check CHECK (
    provider_scope IN (
        'OPENAI_TEXT', 'OPENAI_VISION', 'OPENAI_IMAGE', 'OPENAI_AUDIO',
        'GEMINI_TEXT', 'GEMINI_VISION', 'GEMINI_IMAGE', 'GEMINI_AUDIO', 'GEMINI_VIDEO',
        'STOCK_MEDIA_SEARCH', 'LOCAL_FEEDBACK_MEMORY',
        'TELEGRAM_MESSENGER', 'BALE_MESSENGER', 'EITAA_MESSENGER', 'RUBIKA_MESSENGER', 'SOROUSH_MESSENGER'
    )
);
