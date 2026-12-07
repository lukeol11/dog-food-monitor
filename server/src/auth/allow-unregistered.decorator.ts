import { SetMetadata } from '@nestjs/common'

export const ALLOW_UNREGISTERED = 'allowUnregistered'

export const AllowUnregistered = () => SetMetadata(ALLOW_UNREGISTERED, true)
