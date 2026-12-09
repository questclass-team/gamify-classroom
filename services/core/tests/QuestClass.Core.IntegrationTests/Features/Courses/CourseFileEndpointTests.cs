using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    public sealed class CourseFileEndpointTests : CourseTestBase
    {
        public CourseFileEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task CreateFile_ShouldStoreTheFileAndLetMembersDownloadItUnderItsName()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var content = PdfBytes("Zasady zaliczenia");

            var activity = await CreateFileActivityAsync(section.Id, "Sylabus 2026 – zasady.pdf", content);

            activity.Kind.ShouldBe("file");
            activity.File.ShouldBe(new CourseFileResponse("Sylabus 2026 – zasady.pdf", content.Length, "application/pdf"));
            (activity.Body, activity.Url, activity.StartsAt).ShouldBe((null, null, null));
            (await GetCourseAsync(Student)).Sections[0].Activities.Single().File.ShouldBe(activity.File);

            foreach (var caller in new[] { Teacher, Student })
            {
                var download = await SendAsAsync(caller, HttpMethod.Get, $"{CourseUrl}/activities/{activity.Id}/file");

                download.StatusCode.ShouldBe(HttpStatusCode.OK);
                (await download.Content.ReadAsByteArrayAsync()).ShouldBe(content);
                download.Content.Headers.ContentType!.MediaType.ShouldBe("application/pdf");
                download.Content.Headers.ContentDisposition!.DispositionType.ShouldBe("attachment");
                download.Content.Headers.ContentDisposition.FileNameStar.ShouldBe("Sylabus 2026 – zasady.pdf");
                download.Headers.GetValues("X-Content-Type-Options").ShouldBe(["nosniff"]);
            }
        }

        [Fact]
        public async Task CreateFile_ShouldTakeTheTypeFromTheFileNotFromTheBrowser()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var form = Form(("notatki.TXT", "Notatki z wykładu"u8.ToArray(), "text/html"), ("kind", "file"), ("title", "Notatki"));

            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections/{section.Id}/activities", form);

            response.StatusCode.ShouldBe(HttpStatusCode.Created);
            (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!.File!.ContentType.ShouldBe("text/plain");
        }

        [Theory]
        [MemberData(nameof(InvalidFileForms))]
        public async Task CreateFile_WithInvalidForm_ShouldReturnTheErrorUnderTheFieldAndStoreNothing(string @case, string field)
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");

            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections/{section.Id}/activities", InvalidForm(@case));

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue(@case);
            StoredFileCount("activities").ShouldBe(0);
            (await GetCourseAsync(Teacher)).Sections[0].Activities.ShouldBeEmpty();
        }

        public static TheoryData<string, string> InvalidFileForms()
        {
            return new TheoryData<string, string>
            {
                { "no file", "File" },
                { "program", "File" },
                { "no extension", "File" },
                { "empty", "File" },
                { "html named pdf", "File" },
                { "binary named txt", "File" },
                { "over 20 MB", "File" },
                { "name over 255", "File" },
                { "kind page", "Kind" },
                { "no title", "Title" }
            };
        }

        [Fact]
        public async Task CreateFile_InAnotherCoursesSection_ShouldReturnNotFound()
        {
            await GivenGroupAsync();
            var otherGroup = await AddGroupAsync(Teacher, "Bazy danych");

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Post,
                $"/api/core/groups/{otherGroup.Id}/course/sections/{(await CreateSectionAsync("Tydzień 1")).Id}/activities",
                FileActivityForm("Sylabus.pdf", PdfBytes()));

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.SectionNotFound");
        }

        [Fact]
        public async Task ReplaceFile_ShouldServeTheNewFileAndRemoveTheOldOne()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var activity = await CreateFileActivityAsync(section.Id, "Sylabus.pdf");
            var newContent = "a;b\n1;2\n"u8.ToArray();

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                $"{CourseUrl}/activities/{activity.Id}/file",
                Form(("oceny.csv", newContent, "text/csv")));

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var replaced = (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!;
            replaced.File.ShouldBe(new CourseFileResponse("oceny.csv", newContent.Length, "text/csv"));
            (replaced.Id, replaced.Title).ShouldBe((activity.Id, activity.Title));
            var download = await SendAsAsync(Student, HttpMethod.Get, $"{CourseUrl}/activities/{activity.Id}/file");
            (await download.Content.ReadAsByteArrayAsync()).ShouldBe(newContent);
            StoredFileCount("activities").ShouldBe(1);
        }

        [Fact]
        public async Task ReplaceFile_OfAnotherKind_ShouldReturnTheErrorUnderFile()
        {
            await GivenGroupAsync();
            var page = await CreatePageAsync((await CreateSectionAsync("Tydzień 1")).Id, "Strona");

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                $"{CourseUrl}/activities/{page.Id}/file",
                Form(("Sylabus.pdf", PdfBytes(), "application/pdf")));

            (await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest)).GetProperty("errors").TryGetProperty("File", out _).ShouldBeTrue();
            StoredFileCount("activities").ShouldBe(0);
        }

        [Fact]
        public async Task ReplaceFile_WithAnInvalidFile_ShouldKeepTheOldOne()
        {
            await GivenGroupAsync();
            var content = PdfBytes();
            var activity = await CreateFileActivityAsync((await CreateSectionAsync("Tydzień 1")).Id, content: content);

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                $"{CourseUrl}/activities/{activity.Id}/file",
                Form(("strona.pdf", "<html><script>alert(1)</script></html>"u8.ToArray(), "application/pdf")));

            await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            var download = await SendAsAsync(Teacher, HttpMethod.Get, $"{CourseUrl}/activities/{activity.Id}/file");
            (await download.Content.ReadAsByteArrayAsync()).ShouldBe(content);
        }

        [Fact]
        public async Task Patch_OfAFileActivity_ShouldKeepItsFile()
        {
            await GivenGroupAsync();
            var activity = await CreateFileActivityAsync((await CreateSectionAsync("Tydzień 1")).Id);

            var response = await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{activity.Id}", new { title = "Sylabus (nowy)", hidden = true });

            var patched = (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!;
            (patched.Title, patched.Hidden, patched.File).ShouldBe(("Sylabus (nowy)", true, activity.File));
        }

        [Fact]
        public async Task Download_OfAHiddenFile_ShouldBeNotFoundForStudentsOnly()
        {
            await GivenGroupAsync();
            var activity = await CreateFileActivityAsync((await CreateSectionAsync("Tydzień 1")).Id, hidden: true);
            var url = $"{CourseUrl}/activities/{activity.Id}/file";

            (await SendAsAsync(Teacher, HttpMethod.Get, url)).StatusCode.ShouldBe(HttpStatusCode.OK);
            (await (await SendAsAsync(Student, HttpMethod.Get, url)).ShouldBeProblemAsync(HttpStatusCode.NotFound))
                .Title().ShouldBe("Courses.ActivityNotFound");
        }

        [Fact]
        public async Task Download_OfAnotherKindOrAnotherCourse_ShouldReturnNotFound()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var page = await CreatePageAsync(section.Id, "Strona");
            var file = await CreateFileActivityAsync(section.Id);
            var otherGroup = await AddGroupAsync(Teacher, "Bazy danych");

            (await SendAsAsync(Teacher, HttpMethod.Get, $"{CourseUrl}/activities/{page.Id}/file")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
            (await SendAsAsync(Teacher, HttpMethod.Get, $"/api/core/groups/{otherGroup.Id}/course/activities/{file.Id}/file"))
                .StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        [Fact]
        public async Task DeleteActivityAndSection_ShouldRemoveTheirFiles()
        {
            await GivenGroupAsync();
            var first = await CreateSectionAsync("Tydzień 1");
            var second = await CreateSectionAsync("Tydzień 2");
            var single = await CreateFileActivityAsync(first.Id);
            await CreateFileActivityAsync(second.Id);
            await CreateFileActivityAsync(second.Id, "Zadania.pdf");
            await CreatePageAsync(second.Id, "Strona");
            StoredFileCount("activities").ShouldBe(3);

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/activities/{single.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            StoredFileCount("activities").ShouldBe(2);

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/sections/{second.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            StoredFileCount("activities").ShouldBe(0);
        }

        [Fact]
        public async Task OpenApiDocument_ShouldOfferBothBodiesOfTheCreateActivityOperation()
        {
            var response = await Client.GetAsync("/api/core/swagger/v1/swagger.json");

            using var document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync());
            var content = document.RootElement
                .GetProperty("paths")
                .GetProperty("/api/core/groups/{groupId}/course/sections/{sectionId}/activities")
                .GetProperty("post")
                .GetProperty("requestBody")
                .GetProperty("content");
            content.TryGetProperty("application/json", out _).ShouldBeTrue();
            var form = content.GetProperty("multipart/form-data").GetProperty("schema").GetProperty("properties");
            form.EnumerateObject().Select(property => property.Name).ShouldBe(["kind", "file", "title", "summary", "hidden"]);
            form.GetProperty("file").GetProperty("format").GetString().ShouldBe("binary");
        }

        private static MultipartFormDataContent InvalidForm(string @case)
        {
            return @case switch
            {
                "no file" => Form(null, ("kind", "file"), ("title", "Plik")),
                "program" => FileActivityForm("setup.exe", "MZ\u0090\0"u8.ToArray()),
                "no extension" => FileActivityForm("README", "tekst"u8.ToArray()),
                "empty" => FileActivityForm("pusty.pdf", []),
                "html named pdf" => FileActivityForm("sylabus.pdf", "<!DOCTYPE html><script>alert(1)</script>"u8.ToArray()),
                "binary named txt" => FileActivityForm("notatki.txt", [0x7F, 0x45, 0x4C, 0x46, 0x00, 0x01]),
                "over 20 MB" => FileActivityForm("duzy.pdf", [.. PdfBytes(), .. new byte[20 * 1024 * 1024]]),
                "name over 255" => FileActivityForm(new string('a', 252) + ".pdf", PdfBytes()),
                "kind page" => Form(("Sylabus.pdf", PdfBytes(), "application/pdf"), ("kind", "page"), ("title", "Plik")),
                "no title" => Form(("Sylabus.pdf", PdfBytes(), "application/pdf"), ("kind", "file"), ("title", " ")),
                _ => throw new ArgumentOutOfRangeException(nameof(@case))
            };
        }
    }
}
