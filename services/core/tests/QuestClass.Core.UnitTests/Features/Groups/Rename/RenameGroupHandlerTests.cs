using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Rename;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Groups.Rename
{
    public sealed class RenameGroupHandlerTests
    {
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly RenameGroupHandler _handler;
        private readonly Guid _teacherId = Guid.CreateVersion7();
        private readonly Group _group;

        public RenameGroupHandlerTests()
        {
            _handler = new RenameGroupHandler(_groups, NullLogger<RenameGroupHandler>.Instance);
            _group = new Group { Name = "Algorytmy", TeacherId = _teacherId, CreatedAt = DateTimeOffset.UtcNow };

            _groups.GetOwnedAsync(_group.Id, _teacherId, Arg.Any<CancellationToken>()).Returns(_group);
            _groups.TryRenameAsync(default, default!).ReturnsForAnyArgs(true);
            _groups.GetStudentsAsync(_group.Id, Arg.Any<CancellationToken>()).Returns([]);
        }

        [Fact]
        public async Task HandleAsync_ShouldSaveTheTrimmedNameAndReturnTheGroup()
        {
            var result = await RenameAsync(_group.Id, "  Algorytmy – grupa 2 ");

            await _groups.Received(1).TryRenameAsync(_group.Id, "Algorytmy – grupa 2", Arg.Any<CancellationToken>());
            result.Value.Id.ShouldBe(_group.Id);
            result.Value.Name.ShouldBe("Algorytmy – grupa 2");
            result.Value.ArchivedAt.ShouldBeNull();
        }

        [Fact]
        public async Task HandleAsync_WhenNameDoesNotChange_ShouldNotWriteAnything()
        {
            var result = await RenameAsync(_group.Id, " Algorytmy ");

            result.Value.Name.ShouldBe("Algorytmy");
            await _groups.DidNotReceiveWithAnyArgs().TryRenameAsync(default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsArchived_ShouldReturnConflictAndKeepTheName()
        {
            _group.ArchivedAt = DateTimeOffset.UtcNow;

            var result = await RenameAsync(_group.Id, "Nowa nazwa");

            result.Error.Code.ShouldBe("Groups.Archived");
            result.Error.Type.ShouldBe(ErrorType.Conflict);
            await _groups.DidNotReceiveWithAnyArgs().TryRenameAsync(default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsArchivedDuringTheRename_ShouldReturnConflict()
        {
            _groups.TryRenameAsync(_group.Id, "Nowa nazwa", Arg.Any<CancellationToken>()).Returns(false);

            var result = await RenameAsync(_group.Id, "Nowa nazwa");

            result.Error.Code.ShouldBe("Groups.Archived");
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsNotTheCallers_ShouldReturnNotFoundAndRenameNothing()
        {
            var result = await RenameAsync(Guid.CreateVersion7(), "Nowa nazwa");

            result.Error.Code.ShouldBe("Groups.NotFound");
            await _groups.DidNotReceiveWithAnyArgs().TryRenameAsync(default, default!);
        }

        private Task<Result<GroupDetailResponse>> RenameAsync(Guid groupId, string name)
        {
            return _handler.HandleAsync(groupId, _teacherId, new RenameGroupRequest(name));
        }
    }
}
