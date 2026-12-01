using QuestClass.Core.Features.Groups.Rename;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Groups.Rename
{
    public sealed class RenameGroupValidatorTests
    {
        private readonly RenameGroupValidator _validator = new();

        [Theory]
        [InlineData("Algorytmy – grupa 2 (zima)")]
        [InlineData("A")]
        [InlineData("  Ćwiczenia  ")]
        public void Validate_WhenNameIsValid_ShouldPass(string name)
        {
            _validator.Validate(new RenameGroupRequest(name)).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        [InlineData(null)]
        public void Validate_WhenNameIsMissing_ShouldFail(string? name)
        {
            var result = _validator.Validate(new RenameGroupRequest(name!));

            var error = result.Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("Name");
            error.ErrorMessage.ShouldBe("Group name is required.");
        }

        [Fact]
        public void Validate_ShouldUseTheSameLengthLimitAsCreatingAGroup()
        {
            var longest = new string('a', 100);

            _validator.Validate(new RenameGroupRequest($"  {longest}  ")).IsValid.ShouldBeTrue();
            _validator.Validate(new RenameGroupRequest(longest + "a")).Errors.ShouldHaveSingleItem().ErrorMessage
                .ShouldBe("Group name must not exceed 100 characters.");
        }
    }
}
