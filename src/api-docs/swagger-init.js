// Documentazione delle API (cnouleg.web.app/api/): Swagger UI ospitato insieme al sito,
// senza servizi esterni. openapi.yaml è una copia di docs/openapi.yaml del server.
window.ui = SwaggerUIBundle({
  url: '/api/openapi.yaml',
  dom_id: '#swagger-ui',
  deepLinking: true,
  // Niente badge di validazione: manderebbe il file a validator.swagger.io
  validatorUrl: null,
  docExpansion: 'list',
  defaultModelsExpandDepth: 0,
  filter: true,
  // Il token inserito con "Authorize" resta solo finché la pagina è aperta
  persistAuthorization: false,
});
