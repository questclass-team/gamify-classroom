using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Kokpit
{
    public sealed class FolderEndpointTests : IntegrationTestBase
    {
        private const string Url = "/api/core/me/folders";

        private User _teacher = null!;
        private Group _first = null!;
        private Group _second = null!;

        public FolderEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldTakeTheGroupsOutOfTheirFolders()
        {
            await GivenTwoGroupsAsync();
            var old = await CreateAsync("Stary", _first.Id);

            var folder = await CreateAsync("  Semestr zimowy ", _second.Id, _first.Id, _second.Id);

            folder.Name.ShouldBe("Semestr zimowy");
            folder.Color.ShouldBe("cobalt");
            folder.GroupIds.ShouldBe([_second.Id, _first.Id]);
            var folders = await ListAsync(_teacher);
            folders.Select(item => item.Id).ShouldBe([old.Id, folder.Id]);
            folders[0].GroupIds.ShouldBeEmpty();
            folders[1].GroupIds.ShouldBe([_second.Id, _first.Id]);
        }

        [Fact]
        public async Task List_ShouldReturnTheShapeTheFrontendReadsAndOnlyOnesOwn()
        {
            await GivenTwoGroupsAsync();
            await CreateAsync("Mój");
            var student = await AddUserAsync("kwojcik");

            var body = await (await SendAsAsync(_teacher, HttpMethod.Get, Url)).Content.ReadFromJsonAsync<JsonElement>();

            // frontend/src/api/kokpit.ts: Folder
            body[0].EnumerateObject().Select(property => property.Name)
                .ShouldBe(["id", "name", "color", "groupIds", "createdAt"]);
            (await ListAsync(student)).ShouldBeEmpty();
        }

        [Fact]
        public async Task PutAndRemove_ShouldMoveTheGroupBetweenFolders()
        {
            await GivenTwoGroupsAsync();
            var a = await CreateAsync("A", _first.Id);
            var b = await CreateAsync("B", _second.Id);

            (await SendAsync(HttpMethod.Put, $"{b.Id}/groups/{_first.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await SendAsync(HttpMethod.Put, $"{b.Id}/groups/{_second.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await ListAsync(_teacher)).Select(folder => folder.GroupIds.Count).ShouldBe([0, 2]);
            (await ListAsync(_teacher))[1].GroupIds.ShouldBe([_second.Id, _first.Id]);

            var notInside = await SendAsync(HttpMethod.Delete, $"{a.Id}/groups/{_first.Id}");
            var removed = await SendAsync(HttpMethod.Delete, $"{b.Id}/groups/{_second.Id}");

            await notInside.ShouldBeProblemAsync(HttpStatusCode.NotFound);
            removed.StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await ListAsync(_teacher))[1].GroupIds.ShouldBe([_first.Id]);
        }

        [Fact]
        public async Task Put_ShouldPlaceTheMovedGroupLast()
        {
            await GivenTwoGroupsAsync();
            var third = await AddGroupAsync(_teacher, "Grafika");
            await CreateAsync("A", _first.Id);
            var b = await CreateAsync("B", _second.Id, third.Id);

            (await SendAsync(HttpMethod.Put, $"{b.Id}/groups/{_first.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await ListAsync(_teacher))[1].GroupIds.ShouldBe([_second.Id, third.Id, _first.Id]);
        }

        [Fact]
        public async Task Update_ShouldRenameAndRecolorWithoutLosingGroups()
        {
            await GivenTwoGroupsAsync();
            var folder = await CreateAsync("Zajęcia", _first.Id);
            await CreateAsync("Inny");

            var upper = await PatchAsync(folder.Id, new { name = "ZAJĘCIA" });
            var recolored = await PatchAsync(folder.Id, new { color = "rose" });
            var taken = await PatchAsync(folder.Id, new { name = "inny" });

            upper.StatusCode.ShouldBe(HttpStatusCode.OK);
            var result = (await recolored.Content.ReadFromJsonAsync<FolderResponse>())!;
            result.Name.ShouldBe("ZAJĘCIA");
            result.Color.ShouldBe("rose");
            result.GroupIds.ShouldBe([_first.Id]);
            await ShouldNameAsync(taken, "Name");
        }

        [Fact]
        public async Task Create_WithTheSameNameAtTheSameTime_ShouldMakeOneFolder()
        {
            await GivenTwoGroupsAsync();

            var responses = await Task.WhenAll(new[] { "Zajęcia", "zajęcia", "ZAJĘCIA" }
                .Select(name => SendAsync(HttpMethod.Post, "", new { name, color = "iris" })));

            responses.Count(response => response.StatusCode == HttpStatusCode.Created).ShouldBe(1);
            responses.Count(response => response.StatusCode == HttpStatusCode.BadRequest).ShouldBe(2);
            (await ListAsync(_teacher)).ShouldHaveSingleItem();
        }

        [Fact]
        public async Task Create_WithSomeoneElsesGroup_ShouldReturnNotFoundAndMakeNothing()
        {
            await GivenTwoGroupsAsync();
            var foreign = await AddGroupAsync(await AddUserAsync("mwisniewski", Role.Teacher), "Cudza");

            await (await SendAsync(HttpMethod.Post, "", new { name = "Folder", color = "iris", groupIds = new[] { foreign.Id } }))
                .ShouldBeProblemAsync(HttpStatusCode.NotFound);

            (await ListAsync(_teacher)).ShouldBeEmpty();
            var folder = await CreateAsync("Folder");
            await (await SendAsync(HttpMethod.Put, $"{folder.Id}/groups/{foreign.Id}")).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        }

        [Fact]
        public async Task Create_PastTwentyFolders_ShouldReturnConflict()
        {
            await GivenTwoGroupsAsync();

            for (var index = 0; index < GroupFolder.MaxPerUser; index++)
            {
                await CreateAsync($"Folder {index}");
            }

            var problem = await (await SendAsync(HttpMethod.Post, "", new { name = "Za dużo", color = "iris" }))
                .ShouldBeProblemAsync(HttpStatusCode.Conflict);
            problem.Title().ShouldBe("Folders.LimitReached");
        }

        [Fact]
        public async Task Delete_ShouldPutItsGroupsBackOutside()
        {
            await GivenTwoGroupsAsync();
            var folder = await CreateAsync("Folder", _first.Id);

            (await SendAsync(HttpMethod.Delete, $"{folder.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await ListAsync(_teacher)).ShouldBeEmpty();
            (await CreateAsync("Nowy", _first.Id)).GroupIds.ShouldBe([_first.Id]);
        }

        [Fact]
        public async Task SomeoneElsesFolder_ShouldBeNotFound()
        {
            await GivenTwoGroupsAsync();
            var folder = await CreateAsync("Mój", _first.Id);
            var student = await AddUserAsync("kwojcik");
            await AddGroupMemberAsync(_first, student);

            foreach (var (method, path, body) in new (HttpMethod, string, object?)[]
                     {
                         (HttpMethod.Patch, "", new { name = "Cudzy" }),
                         (HttpMethod.Delete, "", null),
                         (HttpMethod.Put, $"/groups/{_first.Id}", null),
                         (HttpMethod.Delete, $"/groups/{_first.Id}", null)
                     })
            {
                await (await SendAsAsync(student, method, $"{Url}/{folder.Id}{path}", body))
                    .ShouldBeProblemAsync(HttpStatusCode.NotFound);
            }

            var kept = (await ListAsync(_teacher)).ShouldHaveSingleItem();
            kept.Name.ShouldBe("Mój");
            kept.GroupIds.ShouldBe([_first.Id]);
        }

        [Fact]
        public async Task List_ShouldNotShowAGroupTheStudentHasLeft()
        {
            await GivenTwoGroupsAsync();
            var student = await AddUserAsync("kwojcik");
            await AddGroupMemberAsync(_first, student);
            (await SendAsAsync(student, HttpMethod.Post, Url, new { name = "Mój", color = "iris", groupIds = new[] { _first.Id } }))
                .StatusCode.ShouldBe(HttpStatusCode.Created);

            (await SendAsAsync(_teacher, HttpMethod.Delete, $"/api/core/groups/{_first.Id}/students/{student.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await ListAsync(student)).ShouldHaveSingleItem().GroupIds.ShouldBeEmpty();
        }

        private async Task GivenTwoGroupsAsync()
        {
            _teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            _first = await AddGroupAsync(_teacher, "Algorytmy");
            _second = await AddGroupAsync(_teacher, "Bazy danych");
        }

        private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, object? body = null)
        {
            return SendAsAsync(_teacher, method, path.Length == 0 ? Url : $"{Url}/{path}", body);
        }

        private Task<HttpResponseMessage> PatchAsync(Guid folderId, object body)
        {
            return SendAsync(HttpMethod.Patch, $"{folderId}", body);
        }

        private async Task<FolderResponse> CreateAsync(string name, params Guid[] groupIds)
        {
            var response = await SendAsync(HttpMethod.Post, "", new { name, color = "cobalt", groupIds });
            response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());

            return (await response.Content.ReadFromJsonAsync<FolderResponse>())!;
        }

        private async Task<List<FolderResponse>> ListAsync(User caller)
        {
            var response = await SendAsAsync(caller, HttpMethod.Get, Url);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<List<FolderResponse>>())!;
        }

        private static async Task ShouldNameAsync(HttpResponseMessage response, string field)
        {
            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe([field]);
        }
    }
}
