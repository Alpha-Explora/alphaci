import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import type { Request } from 'express';

import { singleQueryValue } from './single-query-value';

const queryStringParam = createParamDecorator(
  (name: string, context: ExecutionContext): string | undefined =>
    singleQueryValue(context.switchToHttp().getRequest<Request>().query[name]),
);

export function QueryString(name: string): ParameterDecorator {
  return (target, propertyKey, parameterIndex) => {
    queryStringParam(name)(target, propertyKey, parameterIndex);
    if (propertyKey === undefined) return;
    const descriptor = Object.getOwnPropertyDescriptor(target, propertyKey);
    if (descriptor)
      ApiQuery({ name, required: false, type: String })(
        target,
        propertyKey,
        descriptor,
      );
  };
}
