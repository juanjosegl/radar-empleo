import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { Global, Injectable, Module } from '@nestjs/common';
import { getProfile, getSnapshot, saveProfile } from '../../../lib/store.ts';

// Adaptadores de AWS detrás de clases inyectables: las pruebas los reemplazan sin tocar DynamoDB ni Lambda.
@Injectable()
export class StoreService {
  getSnapshot = getSnapshot;
  getProfile = getProfile;
  saveProfile = saveProfile;
}

@Injectable()
export class CollectorService {
  private readonly lambda = new LambdaClient({});

  // Invocación asíncrona: la API responde sin esperar a que termine la recolección.
  async trigger(): Promise<void> {
    await this.lambda.send(new InvokeCommand({ FunctionName: process.env.COLLECTOR_FUNCTION, InvocationType: 'Event' }));
  }
}

@Global()
@Module({ providers: [StoreService, CollectorService], exports: [StoreService, CollectorService] })
export class AwsModule {}
