// Valores públicos: salen de los Outputs del stack de CloudFormation (sam deploy).
export const CONFIG = {
  apiUrl: 'https://14vtzk06bl.execute-api.us-east-2.amazonaws.com',
  cognitoDomain: 'https://radar-empleo-807857683278.auth.us-east-2.amazoncognito.com',
  clientId: 'saa9tkbjtcd0b33adbe62vurn',
  repoUrl: 'https://github.com/juanjosegl/radar-empleo',
} as const;
