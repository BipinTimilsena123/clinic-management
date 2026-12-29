import express from 'express';
import cors from 'cors';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import authRoutes from './modules/auth/routes.js';
import usersRoutes from './modules/users/routes.js';
import appointmentRoutes from './modules/appointments/routes.js';
import reportRoutes from './modules/reports/routes.js';
import { appointmentNotesRouter, notesRouter } from './modules/notes/routes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();
const swaggerDoc = YAML.load('./swagger.yaml');

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/health', async (req, res) => {
  res.json({ message: 'Server is up and healthy!' });
});

app.use('/api/auth', authRoutes);
app.use('/api', usersRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));
app.get('/swagger.yaml', (req, res) =>
  res.type('application/yaml').sendFile(path.resolve('./swagger.yaml'))
);
app.use('/api/appointments', appointmentNotesRouter);
app.use('/api/notes', notesRouter);

app.use((req, res) => {
  res.status(404).json({
    error: { message: 'Route not found', code: 'NOT_FOUND' }
  });
});

app.use(errorHandler);

export default app;
