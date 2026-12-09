using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Storage;

namespace QuestClass.Core.Features.Courses.GetBannerImage
{
    [Route("api/core/media/banners/{name}")]
    [Tags("Courses")]
    public sealed class GetBannerImageEndpoint : ApiControllerBase
    {
        /// <summary>
        /// A course banner image, without a token: an image tag cannot send one. The address is the <c>banner.url</c>
        /// of the course and group lists; its random name changes with every upload, so the image is cached for a year.
        /// </summary>
        /// <response code="200">The image.</response>
        /// <response code="404">No such banner (also a removed or replaced one).</response>
        [HttpGet]
        [AllowAnonymous]
        [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK, "image/png", "image/jpeg", "image/webp")]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public IActionResult Handle(string name, [FromServices] IMediaStorage mediaStorage)
        {
            // The storage accepts only keys it made, so a name like "../x" is simply not found.
            var content = mediaStorage.OpenRead($"{MediaFolders.Banners}/{name}");

            if (content is null)
            {
                return NotFound();
            }

            Response.Headers.XContentTypeOptions = "nosniff";
            Response.Headers.CacheControl = "public, max-age=31536000, immutable";

            return File(content, FileTypes.ImageContentType(FileTypes.ExtensionOf(name)));
        }
    }
}
