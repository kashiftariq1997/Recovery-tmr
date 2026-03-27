import { HttpStatusCode } from "axios";
import { AdminApiContextWithoutRest } from "node_modules/@shopify/shopify-app-remix/dist/ts/server/clients";
import { FileContentType, FileCreateInput, InputMaybe, StagedUploadHttpMethodType, StagedUploadTargetGenerateUploadResource } from "../types/codegen/admin/admin.types";
import { CustomResponseMessage, CustomResponseOperation, MediaUploadOptions } from "../types/Utils";
import { CustomResponse, CustomError } from "../utils.server";
import queue from "../pqueue.server";
import { CREATE_FILES, CREATE_STAGED_UPLOADS, GET_FILE_STATUS } from "../graphql/admin";

export class ShopifyMedia {
  /**
   * Detects the appropriate Shopify resource type based on MIME type
   */
  private static detectResourceType(mimeType: string): StagedUploadTargetGenerateUploadResource {
    if (!mimeType) return StagedUploadTargetGenerateUploadResource.File;

    if (mimeType.startsWith('image/')) {
      return StagedUploadTargetGenerateUploadResource.Image;
    }

    if (mimeType.startsWith('video/')) {
      return StagedUploadTargetGenerateUploadResource.Video;
    }

    if (
      mimeType === 'model/gltf-binary' ||
      mimeType === 'model/gltf+json' ||
      mimeType === 'application/octet-stream'
    ) {
      return StagedUploadTargetGenerateUploadResource.Model_3D;
    }

    return StagedUploadTargetGenerateUploadResource.File;
  }

  /**
   * Upload a file to Shopify with support for different resource types
   * @param admin Shopify Admin API context
   * @param file File to upload
   * @param options Upload options including alt text and explicit resource type
   * @returns URL of the uploaded file
   */
  static async upload(
    admin: AdminApiContextWithoutRest,
    file: File,
    options: MediaUploadOptions = {}
  ): Promise<string> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      const resourceType = options.resource || this.detectResourceType(file.type);

      const { url, resourceUrl, parameters } = await this.stageUpload(
        admin,
        file,
        resourceType,
        options.fileSize
      );

      await this.uploadToTarget(url, parameters, file);

      return await this.processFile(
        admin,
        resourceUrl,
        {
          alt: options.alt,
          contentType: resourceType
        }
      );
    } catch (error) {
      console.error("ShopifyMedia.upload error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }

  /**
   * Upload multiple files to Shopify in a batch
   * @param admin Shopify Admin API context
   * @param files Array of files to upload
   * @param options Upload options including alt text and explicit resource type
   * @returns Array of URLs of the uploaded files
   */
  static async uploadBatch(
    admin: AdminApiContextWithoutRest,
    files: File[],
    options: MediaUploadOptions = {}
  ): Promise<string[]> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      // Process files sequentially to avoid overwhelming the API
      const uploadPromises = files.map(file => this.upload(admin, file, options));
      return await Promise.all(uploadPromises);

    } catch (error) {
      console.error("ShopifyMedia.uploadBatch error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }

  /**
   * Fast upload a file to Shopify without waiting for processing
   * @param admin Shopify Admin API context
   * @param file File to upload
   * @param options Upload options
   * @returns File ID that can be used to check status later
   */
  static async uploadFast(
    admin: AdminApiContextWithoutRest,
    file: File,
    options: MediaUploadOptions = {}
  ): Promise<string> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      const resourceType = options.resource || this.detectResourceType(file.type);

      const { url, resourceUrl, parameters } = await this.stageUpload(
        admin,
        file,
        resourceType,
        options.fileSize
      );

      await this.uploadToTarget(url, parameters, file);

      const fileInput: FileCreateInput = {
        originalSource: resourceUrl,
        ...(options.alt ? { alt: options.alt } : {}),
        ...(options.contentType ? { contentType: options.contentType as InputMaybe<FileContentType> } : {})
      };

      const response = await queue.add(() =>
        admin.graphql(CREATE_FILES, {
          variables: { files: [fileInput] }
        }).catch((error) => {
          console.error("File create error:", error);
          throw error;
        })
      );

      const json = await response?.json();

      CustomError.shopifyUserErrors(json?.data?.fileCreate?.userErrors);

      const files_created = json?.data?.fileCreate?.files;
      if (!files_created || files_created.length === 0) {
        throw new Error("Failed to create file");
      }

      return files_created[0].id;

    } catch (error) {
      console.error("ShopifyMedia.uploadFast error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }

  /**
   * Upload multiple files to Shopify quickly without waiting for processing
   * @param admin Shopify Admin API context
   * @param files Array of files to upload
   * @param options Upload options
   * @returns Array of file IDs that can be used to check status later
   */
  static async uploadBatchFast(
    admin: AdminApiContextWithoutRest,
    files: File[],
    options: MediaUploadOptions = {}
  ): Promise<string[]> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      // Process files sequentially to avoid overwhelming the API
      const uploadPromises = files.map(file => this.uploadFast(admin, file, options));
      return await Promise.all(uploadPromises);

    } catch (error) {
      console.error("ShopifyMedia.uploadBatchFast error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }

  /**
   * Create a staged upload target
   * @param admin Shopify Admin API context
   * @param file File to upload
   * @param resourceType Resource type (IMAGE, VIDEO, MODEL_3D, FILE)
   * @param fileSize Optional file size
   */
  private static async stageUpload(
    admin: AdminApiContextWithoutRest,
    file: File,
    resourceType: StagedUploadTargetGenerateUploadResource,
    fileSize?: string | number
  ) {
    if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

    const input = [{
      resource: resourceType,
      filename: file.name,
      mimeType: file.type,
      httpMethod: "POST" as InputMaybe<StagedUploadHttpMethodType>,
      ...(fileSize ? { fileSize: String(fileSize) } : {})
    }];

    const response = await queue.add(() =>
      admin.graphql(CREATE_STAGED_UPLOADS, { variables: { input } })
        .catch((error) => {
          console.error("Stage upload error:", error);
          throw error;
        })
    );

    const json = await response?.json();

    CustomError.shopifyUserErrors(json?.data?.stagedUploadsCreate?.userErrors);

    const targets = json?.data?.stagedUploadsCreate?.stagedTargets;
    if (!targets || targets.length === 0) {
      throw new Error("Failed to create staged upload target");
    }

    return targets[0];
  }

  /**
   * Upload file to the staged target
   * @param url Target URL
   * @param parameters Upload parameters
   * @param file File to upload
   */
  private static async uploadToTarget(
    url: string,
    parameters: Array<{ name: string, value: string }>,
    file: File
  ): Promise<void> {
    const formData = new FormData();

    for (const { name, value } of parameters) {
      formData.append(name, value);
    }

    formData.append("file", file);

    const response = await queue.add(() =>
      fetch(url, {
        method: "POST",
        body: formData
      }).catch((error) => {
        console.error("Upload to target error:", error);
        throw error;
      })
    );

    if (!response?.ok) {
      throw new Error(`Upload failed: ${response?.statusText || "Unknown error"} (${response?.status})`);
    }
  }

  /**
   * Create and process the file in Shopify
   * @param admin Shopify Admin API context
   * @param resourceUrl Resource URL from staged upload
   * @param options File creation options
   */
  private static async processFile(
    admin: AdminApiContextWithoutRest,
    resourceUrl: string,
    options: {
      alt?: string,
      contentType?: string
    } = {}
  ): Promise<string> {
    if (!admin) throw new Error("Not authenticated");

    const fileInput: FileCreateInput = {
      originalSource: resourceUrl,
      ...(options.alt ? { alt: options.alt } : {}),
      ...(options.contentType ? { contentType: options.contentType as InputMaybe<FileContentType> } : {})
    };

    const response = await queue.add(() =>
      admin.graphql(CREATE_FILES, {
        variables: { files: [fileInput] }
      }).catch((error) => {
        console.error("File create error:", error);
        throw error;
      })
    );

    const json = await response?.json();

    CustomError.shopifyUserErrors(json?.data?.fileCreate?.userErrors);

    const files_created = json?.data?.fileCreate?.files;
    if (!files_created || files_created.length === 0) {
      throw new Error("Failed to create file");
    }

    const file = files_created[0];

    return await this.checkFileStatus(admin, file.id);
  }

  /**
   * Poll for file status until ready
   * @param admin Shopify Admin API context
   * @param id File ID
   * @returns URL of the processed file
   */
  private static async checkFileStatus(
    admin: AdminApiContextWithoutRest,
    id: string
  ): Promise<string> {
    if (!admin) throw new Error("Not authenticated");

    const maxAttempts = 15;
    const delay = 1000;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const response = await queue.add(() =>
        admin.graphql(GET_FILE_STATUS, {
          variables: { id }
        }).catch((error) => {
          console.error("File status check error:", error);
          throw error;
        })
      );

      const json = await response?.json();

      const node = json?.data?.node;
      if (!node) {
        throw new Error("File not found");
      }

      if (node.fileStatus === "READY") {
        if ('url' in node && node.url) {
          return node.url;
        }

        if ('image' in node && node.image?.url) {
          return node.image.url;
        }

        if ('sources' in node && node.sources && node.sources.length > 0) {
          return node.sources[0].url;
        }

        if ('preview' in node && node.preview?.image?.url) {
          return node.preview.image.url;
        }

        throw new Error("File is ready but no URL is available");
      }

      if (node.fileStatus === "FAILED") {
        const errorDetails = node.fileErrors && node.fileErrors.length > 0
          ? `: ${node.fileErrors.map(e => e.message).join(', ')}`
          : '';
        throw new Error(`File processing failed${errorDetails}`);
      }

      console.log(`File processing in progress (attempt ${attempt + 1}/${maxAttempts})...`);

      await new Promise(resolve => setTimeout(resolve, delay));
    }

    throw new Error("File processing timed out");
  }

  /**
   * Get file information from the fileCreate response
   * Provides more detailed file info than just the URL
   */
  static async uploadWithDetails(
    admin: AdminApiContextWithoutRest,
    file: File,
    options: MediaUploadOptions = {}
  ): Promise<{
    id: string;
    url: string;
    fileStatus: string;
    alt?: string;
    previewUrl?: string;
    mimeType?: string;
    width?: number;
    height?: number;
    fileType: string;
  }> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      const resourceType = options.resource || this.detectResourceType(file.type);

      const { url, resourceUrl, parameters } = await this.stageUpload(
        admin,
        file,
        resourceType,
        options.fileSize
      );

      await this.uploadToTarget(url, parameters, file);

      const fileInput: FileCreateInput = {
        originalSource: resourceUrl,
        ...(options.alt ? { alt: options.alt } : {}),
        ...(options.contentType ? { contentType: options.contentType as InputMaybe<FileContentType> } : {})
      };

      const response = await queue.add(() =>
        admin.graphql(CREATE_FILES, {
          variables: { files: [fileInput] }
        }).catch((error) => {
          console.error("File create error:", error);
          throw error;
        })
      );

      const json = await response?.json();

      CustomError.shopifyUserErrors(json?.data?.fileCreate?.userErrors);

      const files_created = json?.data?.fileCreate?.files;
      if (!files_created || files_created.length === 0) {
        throw new Error("Failed to create file");
      }

      const createdFile = files_created[0];

      if (options.skipProcessing) {
        return {
          id: createdFile.id,
          url: '',
          fileStatus: createdFile.fileStatus,
          alt: typeof createdFile.alt === 'string' ? createdFile.alt : undefined,
          fileType: ('__typename' in createdFile && createdFile.__typename) ? createdFile.__typename : resourceType.toString()
        };
      }

      const fileUrl = await this.checkFileStatus(admin, createdFile.id);

      let fileType = 'GenericFile';
      if (createdFile && '__typename' in createdFile && createdFile.__typename) {
        fileType = createdFile.__typename;
      } else if (resourceType) {
        fileType = resourceType.toString();
      }

      const sources = 'sources' in createdFile && Array.isArray(createdFile.sources)
        ? createdFile.sources
        : null;

      const firstSource = sources && sources.length > 0 ? sources[0] : null;

      const hasVideoSource =
        firstSource &&
        'width' in firstSource &&
        'height' in firstSource;

      const has3dModelSource =
        firstSource &&
        'filesize' in firstSource;

      const previewImage = createdFile.preview?.image;

      return {
        id: createdFile.id,
        url: fileUrl,
        fileStatus: createdFile.fileStatus,
        alt: typeof createdFile.alt === 'string' ? createdFile.alt : undefined,
        previewUrl: previewImage?.url,
        mimeType: firstSource?.mimeType,
        width: hasVideoSource && typeof firstSource.width === 'number' ? firstSource.width :
          typeof previewImage?.width === 'number' ? previewImage.width : undefined,
        height: hasVideoSource && typeof firstSource.height === 'number' ? firstSource.height :
          typeof previewImage?.height === 'number' ? previewImage.height : undefined,
        fileType
      };
    } catch (error) {
      console.error("ShopifyMedia.uploadWithDetails error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }

  /**
   * Upload multiple files with detailed information
   * @param admin Shopify Admin API context
   * @param files Array of files to upload
   * @param options Upload options
   * @returns Array of detailed file information
   */
  static async uploadBatchWithDetails(
    admin: AdminApiContextWithoutRest,
    files: File[],
    options: MediaUploadOptions = {}
  ): Promise<Array<{
    id: string;
    url: string;
    fileStatus: string;
    alt?: string;
    previewUrl?: string;
    mimeType?: string;
    width?: number;
    height?: number;
    fileType: string;
  }>> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      const uploadPromises = files.map(file => this.uploadWithDetails(admin, file, options));
      return await Promise.all(uploadPromises);

    } catch (error) {
      console.error("ShopifyMedia.uploadBatchWithDetails error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }

  /**
   * Get file status from a previously uploaded file ID
   * @param admin Shopify Admin API context
   * @param id File ID
   * @returns File details including URL once processed
   */
  static async getFileStatus(
    admin: AdminApiContextWithoutRest,
    id: string
  ): Promise<{
    id: string;
    url?: string;
    fileStatus: string;
    ready: boolean;
  }> {
    try {
      if (!admin) throw new Response(null, { status: HttpStatusCode.Unauthorized });

      const response = await queue.add(() =>
        admin.graphql(GET_FILE_STATUS, {
          variables: { id }
        }).catch((error) => {
          console.error("File status check error:", error);
          throw error;
        })
      );

      const json = await response?.json();

      const node = json?.data?.node;
      if (!node) {
        throw new Error("File not found");
      }

      let url = undefined;

      if (node.fileStatus === "READY") {
        if ('url' in node && node.url) {
          url = node.url;
        } else if ('image' in node && node.image?.url) {
          url = node.image.url;
        } else if ('sources' in node && node.sources && node.sources.length > 0) {
          url = node.sources[0].url;
        } else if ('preview' in node && node.preview?.image?.url) {
          url = node.preview.image.url;
        }
      }

      return {
        id,
        url,
        fileStatus: node.fileStatus,
        ready: node.fileStatus === "READY"
      };

    } catch (error) {
      console.error("ShopifyMedia.getFileStatus error:", error);

      if (error instanceof CustomResponse) throw error;

      throw CustomResponse.customJson({
        operation: CustomResponseOperation.FAILURE,
        message: CustomResponseMessage.SHOPIFY_GRAPHQL_ERROR,
        error: error instanceof Error ? error.message : String(error),
      }, HttpStatusCode.InternalServerError);
    }
  }
}