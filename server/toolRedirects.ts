import type { RequestHandler } from 'express';
import { getToolSeoById, getToolSeoBySlug } from '../src/data/toolSeo';

export const redirectLegacyToolQuery: RequestHandler = (request, response, next) => {
  const toolValues = new URL(request.originalUrl, 'https://www.neargrowads.com').searchParams.getAll('tool');
  if (toolValues.length === 0) {
    next();
    return;
  }
  if (toolValues.length !== 1) {
    response.status(404).type('text/plain').send('Tool not found.');
    return;
  }

  const tool = getToolSeoById(toolValues[0]) ?? getToolSeoBySlug(toolValues[0]);
  if (!tool) {
    response.status(404).type('text/plain').send('Tool not found.');
    return;
  }

  const target = new URL(request.originalUrl, 'https://www.neargrowads.com');
  target.pathname = `/tools/${tool.slug}`;
  target.searchParams.delete('tool');
  response.redirect(308, `${target.pathname}${target.search}`);
};
