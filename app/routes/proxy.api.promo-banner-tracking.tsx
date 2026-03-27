import type { Prisma } from "@prisma/client";
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "@remix-run/node";
import { HttpStatusCode } from "axios";
import * as yup from "yup";
import db from "../db.server";
import {
  AuthenticateAppProxyType,
  CustomResponseMessage,
  CustomResponseOperation,
  ValidationFieldError,
} from "../types/Utils";
import {
  Authenticate,
  CustomError,
  CustomRequest,
  CustomResponse,
} from "../utils.server";

interface PostPromoBannerTracking {
  banner_id: string;
  event_type: "VIEW" | "CLICK" | "DISMISS";
  market: string;
  cart_data?: Record<string, unknown> | null;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  try {
    await Authenticate.appProxy(request, AuthenticateAppProxyType.PUBLIC_API);
    return new Response(null, { status: HttpStatusCode.MethodNotAllowed });
  } catch (error) {
    return CustomError.loaderCatchError(error);
  }
};

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const { session, searchParams } = await Authenticate.appProxy(
      request,
      AuthenticateAppProxyType.PUBLIC_API,
    );

    switch (request.method) {
      case "POST": {
        const { body } =
          await CustomRequest.data<PostPromoBannerTracking>(request);
        if (!body)
          return CustomResponse.customJson(
            {
              operation: CustomResponseOperation.FAILURE,
              message: CustomResponseMessage.INVALID_REQUEST_BODY,
            },
            HttpStatusCode.BadRequest,
          );

        const validationSchema = yup.object({
          banner_id: yup.string().required(ValidationFieldError.REQUIRED),
          event_type: yup
            .string()
            .oneOf(["VIEW", "CLICK", "DISMISS"], ValidationFieldError.INVALID)
            .required(ValidationFieldError.REQUIRED),
          market: yup.string().required(ValidationFieldError.REQUIRED),
          cart_data: yup.mixed().nullable().optional(),
        });

        await validationSchema.validate(body);

        const tracking = await db.promoBannerTracking.create({
          data: {
            shop: session.shop,
            bannerId: body.banner_id,
            eventType: body.event_type,
            market: body.market,
            cartData: body.cart_data
              ? (body.cart_data as Prisma.InputJsonValue)
              : undefined,
            customerId: searchParams.logged_in_customer_id || null,
          },
        });

        if (!tracking)
          return CustomResponse.customJson(
            {
              operation: CustomResponseOperation.FAILURE,
              message: CustomResponseMessage.DATABASE,
            },
            HttpStatusCode.InternalServerError,
          );

        return CustomResponse.customJson({
          operation: CustomResponseOperation.SUCCESS,
          message: null,
          data: { id: tracking.id },
        });
      }
      case "OPTIONS":
        return new Response(null, { status: HttpStatusCode.NoContent });
      default:
        return new Response(null, { status: HttpStatusCode.MethodNotAllowed });
    }
  } catch (error) {
    return CustomError.actionCatchError(error);
  }
};
