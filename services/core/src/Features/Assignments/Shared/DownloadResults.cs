using Microsoft.AspNetCore.Mvc;

namespace QuestClass.Core.Features.Assignments.Shared
{
    public static class DownloadResults
    {
        /// <summary>
        /// The file as an attachment with the name it was uploaded with, never shown inline: an uploaded file must not run
        /// as a page of this site.
        /// </summary>
        public static FileStreamResult Download(this ControllerBase controller, SubmissionFileContent file)
        {
            controller.Response.Headers.XContentTypeOptions = "nosniff";
            controller.Response.Headers.CacheControl = "private, no-store";

            return controller.File(file.Content, file.ContentType, file.FileName);
        }
    }
}
