import 'reflect-metadata';
import { configure as serverlessExpress } from '@codegenie/serverless-express';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { createApp } from './app.module.ts';

// La aplicación Nest se crea una vez por contenedor y se reutiliza entre invocaciones.
let server: ReturnType<typeof serverlessExpress> | undefined;

export async function handler(event: APIGatewayProxyEventV2, context: Context): Promise<APIGatewayProxyResultV2> {
  server ??= serverlessExpress({ app: (await createApp()).getHttpAdapter().getInstance() });
  return (await server(event, context, () => {})) as APIGatewayProxyResultV2;
}
