// docs/swagger-server.cjs — Classic Swagger UI via swagger-ui-express (backend style)
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger.cjs');

const app = express();
const PORT = Number(process.env.DOCS_PORT || 8080);

app.use(
  '/swagger',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    explorer: false,
    customSiteTitle: 'APT Repository Service API',
    customCss: '.swagger-ui .topbar .download-url-wrapper { display: none }',
  }),
);

app.get('/', (_req, res) => {
  res.redirect('/swagger');
});

app.listen(PORT, () => {
  console.log(`Swagger UI: http://localhost:${PORT}/swagger`);
});
