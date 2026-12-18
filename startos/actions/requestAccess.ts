import { z } from '@start9labs/start-sdk'
import { DependentKey, storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  accessRequestId,
  accessTaskId,
  dependentKeyPermissions,
  requesterName,
  withDependentKeyLock,
} from '../utils'
import { approveAccess } from './approveAccess'

const { InputSpec, Value } = sdk

const pendingRequestResult = (requestId: string) =>
  ({
    version: '1',
    title: i18n('Request Access'),
    message: null,
    result: {
      type: 'single',
      name: i18n('Request'),
      description: null,
      value: requestId,
      masked: false,
      copyable: false,
      qr: false,
      launchable: false,
    },
  }) as const

export const requestAccess = sdk.Action.withInput(
  'request-access',

  async () => ({
    name: i18n('Request Access'),
    description: i18n(
      'Ask for access to one Immich account with an API key the requesting service generated',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'hidden',
    access: 'dependent',
  }),

  InputSpec.of({
    keyHash: Value.text({
      name: i18n('Key Hash'),
      description: i18n('SHA-256 of the API key, in lowercase hex'),
      required: true,
      default: null,
      patterns: [
        {
          regex: '^[0-9a-f]{64}$',
          description: i18n('Must be 64 lowercase hex characters'),
        },
      ],
    }),
    permissions: Value.multiselect({
      name: i18n('Permissions'),
      default: [],
      values: dependentKeyPermissions,
    }),
    label: Value.hidden(
      z
        .string()
        .refine(
          (label) => label.length <= 64 && !/[<>\x00-\x1f\x7f]/.test(label),
          i18n(
            'At most 64 characters, without angle brackets or control characters',
          ),
        )
        .nullish(),
    ),
    // The requester must clear its task when it withdraws the request.
    noTask: Value.hidden(z.boolean().nullish()),
  }),

  async () => null,

  async ({ effects, input, caller }) => {
    if (!caller) throw new Error(i18n('Only a service can request access'))
    if (!input.permissions.length) {
      throw new Error(i18n('Choose at least one permission'))
    }

    const taskOwner = input.noTask ? 'requester' : 'immich'
    return withDependentKeyLock(async () => {
      const existing = (
        (await storeJson.read((s) => s.dependentKeys).once()) ?? []
      ).find((k) => k.keyHash === input.keyHash)
      if (existing) {
        if (
          existing.packageId !== caller ||
          existing.permissions.length !== input.permissions.length ||
          !input.permissions.every((p) => existing.permissions.includes(p))
        ) {
          throw new Error(i18n('This key was already requested'))
        }
        if (existing.keyId) return null
        if (existing.taskOwner !== taskOwner) {
          throw new Error(
            i18n(
              'Withdraw the pending request before changing who raises its approval task',
            ),
          )
        }
        return pendingRequestResult(accessRequestId(existing))
      }

      const request: DependentKey = {
        packageId: caller,
        keyHash: input.keyHash,
        permissions: input.permissions,
        label: input.label?.trim() || null,
        taskOwner,
        userId: null,
        keyId: null,
      }
      const requestId = accessRequestId(request)
      await storeJson.update(
        effects,
        (s) =>
          s && {
            ...s,
            dependentKeys: [...s.dependentKeys, request],
          },
      )
      if (taskOwner === 'requester') return pendingRequestResult(requestId)
      await sdk.action.createOwnTask(effects, approveAccess, 'important', {
        reason: input.permissions.includes('asset.update')
          ? i18n(
              '${packageId} is asking to read and change photos in an Immich account',
              { packageId: requesterName(request) },
            )
          : i18n('${packageId} is asking to read an Immich account', {
              packageId: requesterName(request),
            }),
        replayId: accessTaskId(requestId),
        when: { condition: 'input-not-matches', once: true },
        input: {
          kind: 'partial',
          accept: [{ request: requestId }],
          set: { request: requestId },
        },
      })

      return pendingRequestResult(requestId)
    })
  },
)
