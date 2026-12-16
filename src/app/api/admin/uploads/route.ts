import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json } from "@/lib/http";
import { saveImage, UploadError } from "@/lib/uploads";

export const dynamic = "force-dynamic";

/**
 * 菜品图片上传。仅管理员可用，multipart/form-data 单文件字段名 file。
 * 没有走 readJson：body 是二进制，大小由 saveImage 内部校验（上限 5MB）。
 */
export async function POST(req: Request) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;

    const type = req.headers.get("content-type") ?? "";
    if (!type.includes("multipart/form-data")) throw new UploadError("请使用表单上传图片");

    const form = await req.formData().catch(() => null);
    if (!form) throw new UploadError("请求格式错误");
    const file = form.get("file");
    if (!(file instanceof File)) throw new UploadError("请选择图片文件");

    const saved = await saveImage(file);
    return json(saved, 201);
  } catch (e) {
    return errorResponse(e);
  }
}