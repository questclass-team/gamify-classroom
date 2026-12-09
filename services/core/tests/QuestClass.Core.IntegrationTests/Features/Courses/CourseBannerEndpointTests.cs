using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Groups.ListMine;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    public sealed class CourseBannerEndpointTests : CourseTestBase
    {
        public CourseBannerEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Upload_ShouldShowTheBannerInTheCourseAndBothGroupListsAndServeItWithoutAToken()
        {
            await GivenGroupAsync();
            var image = PngBytes();

            var banner = await UploadBannerAsync(image, focusX: "0.25", focusY: "0.8");

            banner.Url.ShouldStartWith("/api/core/media/banners/");
            (banner.FocusX, banner.FocusY).ShouldBe((0.25, 0.8));
            (await GetCourseAsync(Student)).Banner.ShouldBe(banner);
            (await ReadAsync<List<GroupSummaryResponse>>(Teacher, "/api/core/groups")).Single().Banner.ShouldBe(banner);
            (await ReadAsync<List<MyGroupResponse>>(Student, "/api/core/me/groups")).Single().Banner.ShouldBe(banner);

            var served = await Client.GetAsync(banner.Url);

            served.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await served.Content.ReadAsByteArrayAsync()).ShouldBe(image);
            served.Content.Headers.ContentType!.MediaType.ShouldBe("image/png");
            served.Headers.CacheControl!.Public.ShouldBeTrue();
            served.Headers.GetValues("X-Content-Type-Options").ShouldBe(["nosniff"]);
        }

        [Fact]
        public async Task Upload_WithoutFocus_ShouldCenterIt()
        {
            await GivenGroupAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Put, $"{CourseUrl}/banner", Form(("baner.png", PngBytes(), "image/png")));

            var banner = (await response.Content.ReadFromJsonAsync<CourseBannerResponse>())!;
            (banner.FocusX, banner.FocusY).ShouldBe((0.5, 0.5));
        }

        [Fact]
        public async Task Upload_ShouldKeepTheCourseDetailsAndDetailsShouldKeepTheBanner()
        {
            await GivenGroupAsync();
            var details = new { about = "Opis", code = "ALG-1", startsOn = (string?)null, endsOn = (string?)null, breaks = Array.Empty<object>() };
            (await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, details)).StatusCode.ShouldBe(HttpStatusCode.OK);

            var banner = await UploadBannerAsync();
            (await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, details with { about = "Nowy opis" })).StatusCode.ShouldBe(HttpStatusCode.OK);

            var course = await GetCourseAsync(Student);
            (course.About, course.Code, course.Banner).ShouldBe(("Nowy opis", "ALG-1", banner));
        }

        [Fact]
        public async Task Upload_AgainOrDelete_ShouldRemoveTheOldImage()
        {
            await GivenGroupAsync();
            var first = await UploadBannerAsync();

            var second = await UploadBannerAsync();

            second.Url.ShouldNotBe(first.Url);
            (await Client.GetAsync(first.Url)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            StoredFileCount("banners").ShouldBe(1);

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/banner")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await GetCourseAsync(Teacher)).Banner.ShouldBeNull();
            (await Client.GetAsync(second.Url)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            StoredFileCount("banners").ShouldBe(0);
            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/banner")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }

        [Theory]
        [MemberData(nameof(InvalidBannerForms))]
        public async Task Upload_WithInvalidForm_ShouldReturnTheErrorUnderTheFieldAndStoreNothing(string @case, string field)
        {
            await GivenGroupAsync();

            var form = @case switch
            {
                "no file" => Form(null, ("focusX", "0.5")),
                "pdf" => Form(("baner.png", PdfBytes(), "image/png")),
                "svg" => Form(("baner.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\"/>"u8.ToArray(), "image/svg+xml")),
                "over 2 MB" => Form(("baner.png", PngBytes((2 * 1024 * 1024) + 1), "image/png")),
                "focus over 1" => Form(("baner.png", PngBytes(), "image/png"), ("focusX", "1.5")),
                "focus with a comma" => Form(("baner.png", PngBytes(), "image/png"), ("focusY", "0,5")),
                "focus not a number" => Form(("baner.png", PngBytes(), "image/png"), ("focusY", "NaN")),
                _ => throw new ArgumentOutOfRangeException(nameof(@case))
            };

            var response = await SendAsAsync(Teacher, HttpMethod.Put, $"{CourseUrl}/banner", form);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue(@case);
            StoredFileCount("banners").ShouldBe(0);
            (await GetCourseAsync(Teacher)).Banner.ShouldBeNull();
        }

        public static TheoryData<string, string> InvalidBannerForms()
        {
            return new TheoryData<string, string>
            {
                { "no file", "File" },
                { "pdf", "File" },
                { "svg", "File" },
                { "over 2 MB", "File" },
                { "focus over 1", "FocusX" },
                { "focus with a comma", "FocusY" },
                { "focus not a number", "FocusY" }
            };
        }

        [Fact]
        public async Task PatchFocus_ShouldMoveOnlyTheFocus()
        {
            await GivenGroupAsync();
            var banner = await UploadBannerAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/banner", new { focusX = 0, focusY = 1 });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<CourseBannerResponse>()).ShouldBe(banner with { FocusX = 0, FocusY = 1 });
            (await GetCourseAsync(Student)).Banner.ShouldBe(banner with { FocusX = 0, FocusY = 1 });
        }

        [Fact]
        public async Task PatchFocus_WithoutABannerOrOutOfRange_ShouldBeRefused()
        {
            await GivenGroupAsync();

            (await (await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/banner", new { focusX = 0.5, focusY = 0.5 }))
                .ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.BannerNotFound");

            await UploadBannerAsync();
            var problem = await (await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/banner", new { focusX = -0.1 }))
                .ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty("FocusX", out _).ShouldBeTrue();
            problem.GetProperty("errors").TryGetProperty("FocusY", out _).ShouldBeTrue();
        }

        [Theory]
        [InlineData("0123456789abcdef0123456789abcdef.png")]
        [InlineData("..%2F..%2Fappsettings.json")]
        [InlineData("..%5C..%5Cappsettings.json")]
        [InlineData("x.png")]
        public async Task Image_ThatIsNotAStoredBanner_ShouldReturnNotFound(string name)
        {
            (await Client.GetAsync($"/api/core/media/banners/{name}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        private async Task<T> ReadAsync<T>(QuestClass.Core.Entities.User caller, string url)
        {
            var response = await SendAsAsync(caller, HttpMethod.Get, url);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<T>())!;
        }
    }
}
