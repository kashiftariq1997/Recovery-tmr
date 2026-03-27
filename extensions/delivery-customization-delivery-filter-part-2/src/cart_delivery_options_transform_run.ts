import type {
  CartDeliveryOptionsTransformRunInput,
  CartDeliveryOptionsTransformRunResult,
  Operation
} from "../generated/api";

import { DeliveryOption, Surface } from "./Types";

const DELIVERY_GROUP_TARGET = 1;
const CHANGES: CartDeliveryOptionsTransformRunResult = {
  operations: [],
};
const NO_CHANGES: CartDeliveryOptionsTransformRunResult = {
  operations: [],
};

type Configuration = {};

const parseServiceCode = (serviceCodeRaw: string) => {
  if (serviceCodeRaw !== '0_NOTAVAILABLE' && serviceCodeRaw !== '1_FREE' && !serviceCodeRaw.match(/^\d+_[A-Z0-9]+_\d{4}-\d{2}-\d{2}(_[A-Z0-9]+_\d{4}-\d{2}-\d{2})?$/)) return {
    isOurServiceCode: false,
    index: null,
    serviceCode: null,
    additionalServiceCode: null,
    date: null,
    additionalDate: null,
  };

  const [index, serviceCode, dateString, additionalServiceCode, additionalDateString] = serviceCodeRaw.split('_');
  const date = new Date(dateString);
  const additionalDate = additionalDateString ? new Date(additionalDateString) : null;

  return {
    isOurServiceCode: true,
    index,
    serviceCode,
    additionalServiceCode,
    date,
    additionalDate,
  };
}

const isValidDeliveryDate = (currentDate: Date, deliveryDate: string) => {
  const now = new Date(currentDate);
  const yesterday = new Date(now.setDate(now.getDate() - 1)).getTime();
  const after31Days = new Date(now.setDate(now.getDate() + 31)).getTime();
  const date = new Date(deliveryDate);

  if (date.toString() === 'Invalid Date' || date.getTime() < yesterday || date.getTime() > after31Days) {
    console.error('Invalid delivery date detected, returning NO_CHANGES');
    return false;
  };

  return true;
}

export function cartDeliveryOptionsTransformRun(input: CartDeliveryOptionsTransformRunInput): CartDeliveryOptionsTransformRunResult {
  let notApplicableDeliveryOption = undefined;

  if (input.cart.surface?.value == Surface.ACCELERATED) {
    let freeDeliveryOption = undefined;
    const deliveryGroup = input.cart.deliveryGroups[DELIVERY_GROUP_TARGET];
    if (!deliveryGroup) return NO_CHANGES;

    for (const deliveryOption of deliveryGroup.deliveryOptions) {
      if (deliveryOption.code == 'backup_rate') return NO_CHANGES;

      const { index, serviceCode, additionalServiceCode, date, additionalDate } = parseServiceCode(deliveryOption.code || '');
      if (serviceCode === 'NOTAVAILABLE') {
        notApplicableDeliveryOption = deliveryOption;
        continue;
      }

      if (serviceCode === 'FREE') {
        freeDeliveryOption = deliveryOption;
        continue;
      }

      CHANGES.operations.push({
        deliveryOptionMove: {
          deliveryOptionHandle: deliveryOption.handle,
          index: Number(index),
        }
      })
    }

    if (notApplicableDeliveryOption && CHANGES.operations.length > 1) CHANGES.operations.push({
      deliveryOptionHide: {
        deliveryOptionHandle: notApplicableDeliveryOption.handle,
      }
    })

    if (freeDeliveryOption) CHANGES.operations.push({
      deliveryOptionHide: {
        deliveryOptionHandle: freeDeliveryOption.handle,
      }
    })

    CHANGES.operations.sort((a, b) => {
      if (!a.deliveryOptionMove) return 1;
      if (!b.deliveryOptionMove) return -1;
      return a.deliveryOptionMove.index - b.deliveryOptionMove.index;
    })

    return CHANGES;
  }

  switch (input.cart.deliveryOption?.value) {
    case DeliveryOption.FREE: {
      const deliveryGroup = input.cart.deliveryGroups[DELIVERY_GROUP_TARGET];
      if (!deliveryGroup) return NO_CHANGES;

      const operations: Operation[] = [];
      deliveryGroup.deliveryOptions.forEach((deliveryOption) => {
        if (deliveryOption.code == 'backup_rate') return;

        const { index, serviceCode, additionalServiceCode, date, additionalDate } = parseServiceCode(deliveryOption.code || '');
        if (serviceCode === DeliveryOption.FREE) return;
        operations.push({
          deliveryOptionHide: {
            deliveryOptionHandle: deliveryOption.handle
          }
        });
      });
      return { operations };
    }
    case DeliveryOption.SCHEDULE: default: {
      if (!input.cart.deliveryDate?.value || !isValidDeliveryDate(input.shop.localTime.date, input.cart.deliveryDate.value)) return NO_CHANGES;
      const cartRequestedDeliveryDate = new Date(input.cart.deliveryDate?.value);
      const deliveryGroup = input.cart.deliveryGroups[DELIVERY_GROUP_TARGET];
      if (!deliveryGroup) return NO_CHANGES;

      let allHidden = true;
      let freeDeliveryOption = undefined;
      for (const deliveryOption of deliveryGroup.deliveryOptions) {
        if (deliveryOption.code == 'backup_rate') return NO_CHANGES;

        const { index, serviceCode, additionalServiceCode, date, additionalDate } = parseServiceCode(deliveryOption.code || '');
        if (serviceCode === 'NOTAVAILABLE') {
          notApplicableDeliveryOption = deliveryOption;
          continue;
        }

        if (serviceCode === 'FREE') {
          freeDeliveryOption = deliveryOption;
          continue;
        }

        if (date?.toISOString().split('T')[0] !== cartRequestedDeliveryDate.toISOString().split('T')[0]) {
          CHANGES.operations.push({
            deliveryOptionHide: {
              deliveryOptionHandle: deliveryOption.handle
            }
          });
        } else {
          allHidden = false;
        }
      }

      if (notApplicableDeliveryOption && !allHidden) CHANGES.operations.push({
        deliveryOptionHide: {
          deliveryOptionHandle: notApplicableDeliveryOption.handle,
        }
      })
      if (freeDeliveryOption) {
        CHANGES.operations.push({
          deliveryOptionHide: {
            deliveryOptionHandle: freeDeliveryOption.handle,
          }
        })
      }

      break;
    }
  }

  return CHANGES;
};